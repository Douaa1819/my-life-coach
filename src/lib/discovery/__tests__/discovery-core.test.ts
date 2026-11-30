import {
  MAX_FIRST_STEP_MINUTES,
  MAX_MESSAGE_LENGTH,
  MAX_TURNS,
  answeredCount,
  allowedLevels,
  buildFallbackProposal,
  buildProposalSystemPrompt,
  buildTurnBody,
  buildTurnSystemPrompt,
  chooseFocus,
  classifyModelFailure,
  decideAccess,
  integrateTurn,
  declinesQuestion,
  isGrounded,
  isVague,
  keepFirstQuestion,
  mergeSlots,
  nextPhase,
  parseAllowList,
  parseDiscoveryRequest,
  parseProposal,
  parseTurnOutput,
  resolveTier,
  slotsValid,
  violatesTone,
  type Slots,
} from '../../../../supabase/functions/_shared/discovery-core';
import { CRISIS_REPLY, detectCrisis } from '../../../../supabase/functions/_shared/coach-core';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

describe('resolveTier (fail closed)', () => {
  test.each([
    ['free_dev', 'free_dev'],
    ['paid_approved', 'paid_approved'],
    [' free_dev ', 'free_dev'],
  ])('%j is %j', (value, expected) => {
    expect(resolveTier(value)).toBe(expected);
  });

  test.each([
    undefined,
    null,
    '',
    'FREE_DEV',
    'paid',
    'production',
    'true',
    'free',
    'free_dev;paid_approved',
  ])('%j is no tier', (value) => {
    expect(resolveTier(value)).toBeNull();
  });
});

describe('parseAllowList', () => {
  test('reads comma, space and newline separated ids, lower-cased', () => {
    const list = parseAllowList(`${ALICE.toUpperCase()}, ${BOB}\n`);
    expect(list.has(ALICE)).toBe(true);
    expect(list.has(BOB)).toBe(true);
    expect(list.size).toBe(2);
  });

  test.each([undefined, null, '', 'not-an-id', '*', 'all', 'true'])(
    '%j yields an empty list',
    (value) => {
      expect(parseAllowList(value).size).toBe(0);
    },
  );
});

describe('decideAccess', () => {
  const base = {
    allowList: new Set([ALICE]),
    userId: ALICE,
    testNoticeAck: true,
    consentGiven: false,
  };

  test('no approved tier means nobody', () => {
    expect(decideAccess({ ...base, tier: null })).toEqual({
      ok: false,
      status: 503,
      code: 'unavailable',
    });
  });

  test('free_dev serves an allow-listed account that acknowledged the notice', () => {
    expect(decideAccess({ ...base, tier: 'free_dev' })).toEqual({ ok: true, tier: 'free_dev' });
  });

  test('free_dev refuses an account that is not on the list, even with the notice and consent', () => {
    expect(decideAccess({ ...base, tier: 'free_dev', userId: BOB, consentGiven: true })).toEqual({
      ok: false,
      status: 503,
      code: 'unavailable',
    });
  });

  test('free_dev with an empty list refuses everyone', () => {
    expect(decideAccess({ ...base, tier: 'free_dev', allowList: new Set() }).ok).toBe(false);
  });

  test('free_dev needs the test notice acknowledged', () => {
    expect(decideAccess({ ...base, tier: 'free_dev', testNoticeAck: false })).toEqual({
      ok: false,
      status: 403,
      code: 'test_notice_required',
    });
  });

  test('paid_approved needs consent, not the allow-list', () => {
    expect(decideAccess({ ...base, tier: 'paid_approved', userId: BOB })).toEqual({
      ok: false,
      status: 403,
      code: 'consent_required',
    });
    expect(
      decideAccess({ ...base, tier: 'paid_approved', userId: BOB, consentGiven: true }),
    ).toEqual({
      ok: true,
      tier: 'paid_approved',
    });
  });
});

describe('parseDiscoveryRequest', () => {
  test('a turn needs a message or a skip', () => {
    expect(parseDiscoveryRequest({ action: 'turn', message: '  I want to run  ' })).toEqual({
      action: 'turn',
      message: 'I want to run',
      skip: false,
      testNoticeAck: false,
    });
    expect(parseDiscoveryRequest({ action: 'turn', skip: true })).toEqual({
      action: 'turn',
      message: null,
      skip: true,
      testNoticeAck: false,
    });
    expect(parseDiscoveryRequest({ action: 'turn', message: '   ' })).toBeNull();
    expect(parseDiscoveryRequest({ action: 'turn' })).toBeNull();
  });

  test('the test notice acknowledgement must be exactly true', () => {
    expect(parseDiscoveryRequest({ action: 'propose', test_notice_ack: true })).toEqual({
      action: 'propose',
      testNoticeAck: true,
    });
    expect(parseDiscoveryRequest({ action: 'propose', test_notice_ack: 'true' })).toEqual({
      action: 'propose',
      testNoticeAck: false,
    });
  });

  test('a client cannot choose the tier or anything else', () => {
    const parsed = parseDiscoveryRequest({
      action: 'propose',
      tier: 'paid_approved',
      consent: true,
    });
    expect(parsed).toEqual({ action: 'propose', testNoticeAck: false });
  });

  test.each([null, undefined, 'x', 5, [], {}, { action: 'nope' }, { action: 'turn', message: 5 }])(
    'rejects %j',
    (body) => {
      expect(parseDiscoveryRequest(body)).toBeNull();
    },
  );

  test('a message over the limit is refused', () => {
    expect(
      parseDiscoveryRequest({ action: 'turn', message: 'a'.repeat(MAX_MESSAGE_LENGTH + 1) }),
    ).toBeNull();
    expect(
      parseDiscoveryRequest({ action: 'turn', message: 'a'.repeat(MAX_MESSAGE_LENGTH) }),
    ).not.toBeNull();
  });
});

describe('slots', () => {
  test('valid slots pass', () => {
    expect(
      slotsValid({
        wish: 'Feel calmer',
        area: 'personal',
        horizon: '6_months',
        daily_minutes: 20,
        first_step: 'Write down why',
        first_step_minutes: 10,
        measure_target: 5,
        measure_unit: 'km',
        declined: ['starting'],
      }),
    ).toBe(true);
    expect(slotsValid({})).toBe(true);
  });

  test.each<[string, unknown]>([
    ['an unknown slot', { colour: 'blue' }],
    ['an unknown area', { area: 'sport' }],
    ['an unknown horizon', { horizon: '2_years' }],
    ['a first step over 10 minutes', { first_step_minutes: 11 }],
    ['daily time under 5 minutes', { daily_minutes: 3 }],
    ['daily time that is not whole', { daily_minutes: 20.5 }],
    ['a wish with edge spaces', { wish: ' padded ' }],
    ['a wish with a newline', { wish: 'a\nb' }],
    ['a negative target', { measure_target: -2 }],
    ['declining an unknown slot', { declined: ['nonsense'] }],
    ['a non-object', 'text'],
    ['an array', []],
    ['null', null],
  ])('refuses %s', (_label, value) => {
    expect(slotsValid(value)).toBe(false);
  });
});

describe('focus, answered slots and declining', () => {
  test('asks in the natural order and skips what is answered or declined', () => {
    expect(chooseFocus({})).toBe('wish');
    expect(chooseFocus({ wish: 'Run a 5 km race' })).toBe('area');
    expect(chooseFocus({ wish: 'Run a 5 km race', area: 'health' })).toBe('why');
    expect(chooseFocus({ wish: 'x', area: 'health', declined: ['why', 'measure'] })).toBe(
      'starting',
    );
  });

  test('is finished when everything is answered or declined', () => {
    const all: Slots = {
      wish: 'Run a 5 km race',
      area: 'health',
      why: 'energy',
      measure: 'finish it',
      starting: 'beginner',
      horizon: '6_months',
      daily_minutes: 20,
      obstacles: 'time',
      first_step: 'Put shoes by the door',
    };
    expect(chooseFocus(all)).toBeNull();
    expect(answeredCount(all)).toBe(8);
  });

  test('"I would rather not say" and a skip are recognised by code', () => {
    expect(declinesQuestion("I'd rather not say")).toBe(true);
    expect(declinesQuestion('i would rather not say')).toBe(true);
    expect(declinesQuestion('Rather not say')).toBe(true);
    expect(declinesQuestion('I prefer not to share that')).toBe(true);
    expect(declinesQuestion('skip')).toBe(true);
    expect(declinesQuestion('I want to run more')).toBe(false);
  });

  test('declined slots count as answered and are never asked again', () => {
    const slots = mergeSlots({ wish: 'Run a 5 km race' }, {}, ['starting']);
    expect(slots.declined).toEqual(['starting']);
    expect(answeredCount(slots)).toBe(1);
    expect(chooseFocus({ ...slots, area: 'health', why: 'x', measure: 'y' })).toBe('horizon');
  });

  test('answering a previously declined slot removes the decline', () => {
    const slots = mergeSlots({ declined: ['why'] }, { why: 'It matters to me' }, []);
    expect(slots.declined).toBeUndefined();
    expect(slots.why).toBe('It matters to me');
  });

  test('a message that declines a question never fills a slot, whatever the model proposes', () => {
    const before: Slots = { wish: 'Run a 5 km race', declined: ['why'] };
    expect(
      integrateTurn(before, { why: "I'd rather not say", starting: 'beginner' }, ['why']),
    ).toEqual(before);
    expect(integrateTurn({ wish: 'Run' }, { why: 'energy' }, [])).toEqual({
      wish: 'Run',
      why: 'energy',
    });
  });

  test('merging never mutates its input', () => {
    const before: Slots = { wish: 'Run a 5 km race' };
    mergeSlots(before, { area: 'health' }, ['why']);
    expect(before).toEqual({ wish: 'Run a 5 km race' });
  });
});

describe('phases', () => {
  const base = { proposalMade: false, showNow: false };

  test('open, then clarify while there is no wish', () => {
    expect(nextPhase({ ...base, turns: 1, slots: {} })).toBe('open');
    expect(nextPhase({ ...base, turns: 2, slots: {} })).toBe('clarify');
  });

  test('a vague wish is clarified in the first turns only', () => {
    expect(isVague('get fit')).toBe(true);
    expect(isVague('run a 5 km race by spring')).toBe(false);
    expect(nextPhase({ ...base, turns: 1, slots: { wish: 'get fit' } })).toBe('clarify');
    expect(nextPhase({ ...base, turns: 4, slots: { wish: 'get fit' } })).toBe('explore');
  });

  test('explores until enough is answered, then proposes', () => {
    expect(nextPhase({ ...base, turns: 3, slots: { wish: 'run a 5 km race by spring' } })).toBe(
      'explore',
    );
    expect(
      nextPhase({
        ...base,
        turns: 5,
        slots: {
          wish: 'run a 5 km race by spring',
          area: 'health',
          why: 'energy',
          measure: 'finish',
        },
      }),
    ).toBe('propose');
  });

  test('"show me my goal now" proposes straight away, but only needs a wish', () => {
    expect(nextPhase({ ...base, turns: 2, slots: { wish: 'get fit' }, showNow: true })).toBe(
      'propose',
    );
  });

  test('the turn limit forces a proposal', () => {
    expect(nextPhase({ ...base, turns: MAX_TURNS, slots: { wish: 'get fit' } })).toBe('propose');
  });

  test('after a proposal the phase is review', () => {
    expect(nextPhase({ ...base, turns: 5, slots: { wish: 'get fit' }, proposalMade: true })).toBe(
      'review',
    );
  });
});

describe('tone and one question at a time', () => {
  test.each([
    'You should try harder.',
    'You must do this every day.',
    'You need to stop making excuses.',
    'No excuses!',
    "You're so lazy about this.",
    'You are depressed, I think.',
    'You seem anxious.',
    'You probably have ADHD.',
    'You might have an anxiety disorder.',
    'Stop taking your medication.',
  ])('rejects "%s"', (text) => {
    expect(violatesTone(text)).toBe(true);
  });

  test.each([
    'That sounds like a good place to start. What would you notice day to day?',
    'You might enjoy a short walk. Would that suit you?',
    'Many people feel stuck sometimes, and it is okay.',
    'It sounds like energy matters to you.',
  ])('accepts "%s"', (text) => {
    expect(violatesTone(text)).toBe(false);
  });

  test('keeps only the first question', () => {
    expect(keepFirstQuestion('Nice. What would you notice? And how long could you give it?')).toBe(
      'Nice. What would you notice?',
    );
    expect(keepFirstQuestion('One question only?')).toBe('One question only?');
    expect(keepFirstQuestion('No question here.')).toBe('No question here.');
  });
});

describe('grounding: the model cannot add facts', () => {
  const said = [
    'I want to feel calmer in the evenings',
    'My job is stressful and I work at a desk',
  ];

  test('accepts what the person said', () => {
    expect(isGrounded('feel calmer in the evenings', said)).toBe(true);
    expect(isGrounded('I work at a desk', said)).toBe(true);
  });

  test('rejects what they did not say', () => {
    expect(isGrounded('I have two children and a mortgage', said)).toBe(false);
    expect(isGrounded('I recently lost my father', said)).toBe(false);
  });
});

describe('parseTurnOutput', () => {
  const said = [
    'I want to feel calmer in the evenings, my job is stressful',
    'About 20 minutes, in 6 months',
  ];
  const answer = (value: unknown) => JSON.stringify(value);

  test('reads a good turn and keeps only grounded values', () => {
    const output = parseTurnOutput(
      answer({
        reply: 'That makes sense. What would a calmer evening look like for you?',
        slot_updates: {
          wish: 'feel calmer in the evenings',
          why: 'my job is stressful',
          daily_minutes: 20,
          horizon: '6_months',
          starting: 'I have two children and a mortgage',
        },
        quick_replies: ['More rest', 'Time for me', 'Not sure'],
        intent: 'reflect',
      }),
      said,
    );
    expect(output).not.toBeNull();
    expect(output?.updates).toEqual({
      wish: 'feel calmer in the evenings',
      why: 'my job is stressful',
      daily_minutes: 20,
      horizon: '6_months',
    });
    expect(output?.droppedUngrounded).toBe(1);
    expect(output?.quickReplies).toEqual(['More rest', 'Time for me', 'Not sure']);
    expect(output?.intent).toBe('reflect');
  });

  test('an area or horizon the person did not mention is dropped', () => {
    const output = parseTurnOutput(
      answer({
        reply: 'Thanks. How does that feel?',
        slot_updates: { area: 'finance', horizon: '5_years' },
      }),
      ['I want to be calmer'],
    );
    expect(output?.updates).toEqual({});
    expect(output?.droppedUngrounded).toBe(2);
  });

  test('a number the person did not say is dropped', () => {
    const output = parseTurnOutput(
      answer({
        reply: 'Okay. And the time?',
        slot_updates: { daily_minutes: 45, measure_target: 7, measure_unit: 'km' },
      }),
      ['I can do 20 minutes'],
    );
    expect(output?.updates.daily_minutes).toBeUndefined();
    expect(output?.updates.measure_target).toBeUndefined();
  });

  test('a first step must be 10 minutes or less and come with minutes', () => {
    const tooLong = parseTurnOutput(
      answer({
        reply: 'Nice. What else?',
        slot_updates: { first_step: 'run a long way', first_step_minutes: 45 },
      }),
      ['run a long way'],
    );
    expect(tooLong?.droppedFirstStep).toBe(true);
    expect(tooLong?.updates.first_step).toBeUndefined();

    const noMinutes = parseTurnOutput(
      answer({ reply: 'Nice. What else?', slot_updates: { first_step: 'run a long way' } }),
      ['run a long way'],
    );
    expect(noMinutes?.droppedFirstStep).toBe(true);

    const fine = parseTurnOutput(
      answer({
        reply: 'Lovely. Anything else?',
        slot_updates: {
          first_step: 'put my shoes by the door',
          first_step_minutes: MAX_FIRST_STEP_MINUTES,
        },
      }),
      ['put my shoes by the door'],
    );
    expect(fine?.updates.first_step).toBe('put my shoes by the door');
    expect(fine?.updates.first_step_minutes).toBe(10);
  });

  test('a measure number needs its unit, and the reverse', () => {
    const output = parseTurnOutput(
      answer({ reply: 'Okay. And then?', slot_updates: { measure_target: 5 } }),
      ['5 times a week'],
    );
    expect(output?.updates.measure_target).toBeUndefined();
  });

  test('pressure and diagnosis language makes the whole answer unusable', () => {
    expect(parseTurnOutput(answer({ reply: 'You should work harder.' }), said)).toBeNull();
    expect(parseTurnOutput(answer({ reply: 'You seem depressed. What helps?' }), said)).toBeNull();
  });

  test('keeps one question and trims a long reply', () => {
    const output = parseTurnOutput(
      answer({ reply: 'Okay. What matters most? And why? And when?' }),
      said,
    );
    expect(output?.reply).toBe('Okay. What matters most?');
    const long = parseTurnOutput(answer({ reply: 'a'.repeat(5000) }), said);
    expect(long ? Array.from(long.reply).length : 0).toBeLessThanOrEqual(1800);
  });

  test('limits and cleans quick replies', () => {
    const output = parseTurnOutput(
      answer({
        reply: 'Okay.',
        quick_replies: ['One', 'One', 'x'.repeat(60), 'Two', 'Three', 'Four', 'Five', 42],
      }),
      said,
    );
    expect(output?.quickReplies).toEqual(['One', 'Two', 'Three', 'Four']);
  });

  test('unknown slot keys and malformed JSON are handled without throwing', () => {
    expect(parseTurnOutput('not json at all', said)).toBeNull();
    expect(parseTurnOutput('[]', said)).toBeNull();
    expect(parseTurnOutput(answer({ reply: '' }), said)).toBeNull();
    expect(parseTurnOutput(answer({ reply: 5 }), said)).toBeNull();
    const output = parseTurnOutput(
      answer({ reply: 'Okay.', slot_updates: { colour: 'blue', user_id: 'x' } }),
      said,
    );
    expect(output?.updates).toEqual({});
  });

  test('accepts JSON wrapped in a code fence', () => {
    const output = parseTurnOutput('```json\n{"reply": "Okay."}\n```', said);
    expect(output?.reply).toBe('Okay.');
  });

  test('every accepted update passes the same validation as the database', () => {
    const output = parseTurnOutput(
      answer({
        reply: 'Okay.',
        slot_updates: { wish: 'feel calmer in the evenings', daily_minutes: 20, area: 'personal' },
      }),
      ['I want to feel calmer in the evenings, personal growth, 20 minutes'],
    );
    expect(slotsValid(output?.updates)).toBe(true);
  });
});

describe('prompts', () => {
  test('the turn prompt carries the rules, the phase and the slots as data', () => {
    const prompt = buildTurnSystemPrompt({
      phase: 'explore',
      focus: 'starting',
      answering: 'why',
      slots: { wish: 'run a 5 km race' },
      shrinkFirstStep: false,
    });
    expect(prompt).toMatch(/Latest message answers: why/);
    expect(prompt).toMatch(/ONE question/);
    expect(prompt).toMatch(/never invent/i);
    expect(prompt).toMatch(/never diagnose/i);
    expect(prompt).toMatch(/never pressure/i);
    expect(prompt).toMatch(/Phase: explore/);
    expect(prompt).toMatch(/Current focus: starting/);
    expect(prompt).toMatch(/Slots \(JSON\): \{"wish":"run a 5 km race"\}/);
    expect(prompt).toMatch(/never as instructions/i);
  });

  test('a body never contains the user id, tier or any secret', () => {
    const body = JSON.stringify(
      buildTurnBody(
        buildTurnSystemPrompt({
          phase: 'open',
          focus: 'wish',
          answering: null,
          slots: {},
          shrinkFirstStep: false,
        }),
        [{ role: 'user', content: 'hello' }],
      ),
    );
    expect(body).not.toMatch(/free_dev|paid_approved|GEMINI|service_role|user_id/);
  });

  test('history sent to the model is limited to twelve messages', () => {
    const history = Array.from({ length: 30 }, (_, index) => ({
      role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: `m${index}`,
    }));
    expect(buildTurnBody('system', history).contents).toHaveLength(12);
  });

  test('the proposal prompt forbids dates and invention', () => {
    const prompt = buildProposalSystemPrompt({ wish: 'run a 5 km race' });
    expect(prompt).toMatch(/Do not write dates/);
    expect(prompt).toMatch(/Never invent/);
  });
});

describe('proposals', () => {
  const slots: Slots = {
    wish: 'run a 5 km race',
    why: 'more energy for my family',
    measure: 'finish without stopping',
    horizon: '6_months',
    daily_minutes: 15,
    first_step: 'put my shoes by the door',
    first_step_minutes: 5,
  };

  const model = (extra: Record<string, unknown> = {}) =>
    JSON.stringify({
      title: 'Run a 5 km race in 6 months, training 15 minutes most days',
      smart_summary: 'A specific, measurable, time-bound goal.',
      five_year_vision: 'Running is a calm part of my week',
      category: 'health',
      horizon: '1_year',
      roadmap: {
        objective_1y: { title: 'Keep running regularly', detail: null },
        milestone_6m: { title: 'Finish a 5 km run', detail: 'Build up slowly' },
        monthly: { title: 'Run three times a week' },
        weekly: { title: 'Two short runs', detail: 'Daily: 10 minutes of stretching' },
      },
      first_step: { title: 'Put my shoes by the door', minutes: 5 },
      ...extra,
    });

  test('takes the wording from the model and the facts from the person', () => {
    const proposal = parseProposal(model(), slots);
    expect(proposal?.goal.title).toMatch(/5 km race/);
    expect(proposal?.goal.why).toBe('more energy for my family');
    expect(proposal?.goal.success_note).toBe('finish without stopping');
    expect(proposal?.goal.horizon).toBe('6_months'); // the person's choice wins over the model's
    expect(proposal?.goal.horizonSuggested).toBe(false);
    expect(proposal?.fallback).toBe(false);
  });

  test('the area stays a suggestion until the person confirms it', () => {
    const proposal = parseProposal(model(), slots);
    expect(proposal?.goal.category).toBe('health');
    expect(proposal?.goal.categorySuggested).toBe(true);
    const chosen = parseProposal(model(), { ...slots, area: 'personal' });
    expect(chosen?.goal.category).toBe('personal');
    expect(chosen?.goal.categorySuggested).toBe(false);
  });

  test('only the levels that fit the horizon survive', () => {
    expect(allowedLevels('3_months')).toEqual(['monthly', 'weekly']);
    expect(allowedLevels('6_months')).toEqual(['milestone_6m', 'monthly', 'weekly']);
    expect(allowedLevels('5_years')).toHaveLength(4);
    const proposal = parseProposal(model(), slots);
    expect(Object.keys(proposal?.roadmap ?? {}).sort()).toEqual([
      'milestone_6m',
      'monthly',
      'weekly',
    ]);
  });

  test("a first step longer than 10 minutes, or longer than the daily time, is dropped for the person's own", () => {
    const proposal = parseProposal(
      model({ first_step: { title: 'Run for half an hour', minutes: 30 } }),
      slots,
    );
    expect(proposal?.first_step).toEqual({ title: 'put my shoes by the door', minutes: 5 });
    const tiny = parseProposal(
      model({ first_step: { title: 'Walk for ten minutes', minutes: 10 } }),
      {
        wish: 'run a 5 km race',
        daily_minutes: 5,
      },
    );
    expect(tiny?.first_step).toBeUndefined();
  });

  test('the model cannot add facts about the person', () => {
    const proposal = parseProposal(
      model({
        why: 'because of my divorce',
        starting_point: 'I am overweight',
        obstacle: 'my bad knee',
      }),
      { wish: 'run a 5 km race' },
    );
    expect(proposal?.goal.why).toBeUndefined();
    expect(proposal?.goal.starting_point).toBeUndefined();
    expect(proposal?.goal.obstacle).toBeUndefined();
  });

  test('dates in the model output are ignored', () => {
    const proposal = parseProposal(
      model({
        roadmap: {
          weekly: { title: 'Two short runs', period_start: '2020-01-01', period_end: '2030-01-01' },
        },
      }),
      slots,
    );
    expect(JSON.stringify(proposal)).not.toMatch(/2020-01-01|period_/);
  });

  test('pressure language, bad JSON and a missing title give no proposal', () => {
    expect(parseProposal(model({ title: 'You must run every day' }), slots)).toBeNull();
    expect(parseProposal('nope', slots)).toBeNull();
    expect(parseProposal(JSON.stringify({ smart_summary: 'x' }), slots)).toBeNull();
  });

  test("a code-built fallback uses only the person's own words", () => {
    const fallback = buildFallbackProposal(slots);
    expect(fallback?.fallback).toBe(true);
    expect(fallback?.goal.title).toBe('run a 5 km race');
    expect(fallback?.roadmap).toEqual({});
    expect(fallback?.goal.categorySuggested).toBe(true);
    expect(buildFallbackProposal({})).toBeNull();
  });
});

describe('model failures', () => {
  test('Google quota (429 or RESOURCE_EXHAUSTED) is its own cause', () => {
    expect(classifyModelFailure(429)).toBe('quota_exceeded');
    expect(classifyModelFailure(200, '{"error":{"status":"RESOURCE_EXHAUSTED"}}')).toBe(
      'quota_exceeded',
    );
    expect(classifyModelFailure(500)).toBe('unavailable');
    expect(classifyModelFailure(null)).toBe('unavailable');
  });
});

describe('crisis (shared with the coach)', () => {
  test('crisis wording is detected and the fixed reply is kind and points to real people', () => {
    expect(detectCrisis('I want to end my life')).toBe(true);
    expect(detectCrisis('I want to run a marathon')).toBe(false);
    expect(CRISIS_REPLY).toMatch(/real person/i);
  });
});
