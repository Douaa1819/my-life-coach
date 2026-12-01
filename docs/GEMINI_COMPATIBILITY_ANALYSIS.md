# Analyse de compatibilité : AI Personal Coach et les conditions de l'API Gemini

_Statut : analyse préparatoire, **pas un avis juridique**. Aucun appel Gemini n'a été fait pour la rédiger, et aucune configuration n'a été modifiée. Sources lues le 2026-12-01 : les « Gemini API Additional Terms of Service » (en vigueur depuis le 23 mars 2026, page `aistudio.google.com/docs/terms`) et la « Generative AI Prohibited Use Policy » (dernière modification le 17 décembre 2024). Le texte de ces pages m'est parvenu par une extraction automatique : il faut les relire en entier avant toute décision. Je paraphrase au lieu de recopier._

## 1. Résumé

- **Votre réserve est fondée.** Les conditions contiennent une phrase, dans la section « Use Restrictions », qui réserve AI Studio et l'API Gemini aux développeurs qui construisent avec les modèles de Google à des fins professionnelles ou commerciales, et qui précise « pas pour un usage grand public » (« not for consumer use »).
- **Je ne peux pas dire, avec certitude, si cette phrase interdit une application grand public comme la nôtre.** Elle admet deux lectures (section 3). Je penche pour la lecture étroite, mais c'est mon interprétation, pas un fait.
- **Tant que cette question n'a pas de réponse écrite de Google, il ne faut pas lancer l'IA pour de vrais utilisateurs.** C'est déjà l'état du produit : l'accès à l'IA est fermé par défaut, réservé à une liste de comptes de test, et rien n'a été appelé.
- **L'application reste utilisable sans IA** : le chemin « questions simples », le formulaire rapide, les objectifs, les habitudes et les étapes n'en dépendent pas.

## 2. Ce que disent les conditions (paraphrase)

| Sujet                                   | Ce que disent les conditions                                                                                                                                                                                                                                                       | Section                                    |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Usage professionnel, pas grand public   | L'usage est destiné aux développeurs qui construisent à des fins professionnelles ou commerciales, « not for consumer use ».                                                                                                                                                       | Use Restrictions                           |
| Âge                                     | Il faut avoir 18 ans ou plus. Une application, un site ou un service qui s'adresse aux moins de 18 ans, ou qu'ils sont susceptibles d'utiliser, est interdit.                                                                                                                      | Age Requirements                           |
| Régions                                 | Dans l'Espace économique européen, en Suisse et au Royaume-Uni, seul le niveau payant (Paid Services) peut être utilisé quand une application est mise à disposition d'utilisateurs. Un service ne peut être proposé que dans une région disponible.                               | Use Restrictions                           |
| Données du niveau gratuit               | Le contenu envoyé peut servir à améliorer les produits de Google ; des relecteurs humains peuvent le lire (après détachement du compte, de la clé et du projet). Ne pas envoyer d'informations sensibles, confidentielles ou personnelles.                                         | Unpaid Services                            |
| Données du niveau payant                | Google n'utilise pas les prompts ni les réponses pour améliorer ses produits. Il les journalise pour une durée limitée (non chiffrée) afin de détecter les abus, pour la sécurité et pour des obligations légales.                                                                 | Paid Services                              |
| Qu'est-ce qu'un niveau payant           | Un compte AI Studio rattaché à un projet Cloud avec facturation active, ou un compte Workspace entreprise.                                                                                                                                                                         | Paid Services                              |
| Santé, santé mentale, droit, finance    | Il ne faut pas s'appuyer sur le service pour des conseils médicaux, de santé mentale, juridiques, financiers ou autres conseils professionnels. L'usage en pratique clinique ou pour donner un avis médical est interdit.                                                          | Disclaimers, Use Restrictions              |
| Responsabilité du développeur           | Le développeur est responsable de l'usage du contenu généré, du choix des réglages de sécurité, et de ce que font ses services.                                                                                                                                                    | Use of Generated Content, Use Restrictions |
| Information des utilisateurs finaux     | **Non trouvé** dans ces conditions : aucune obligation explicite de politique de confidentialité ni de consentement. Les obligations légales (RGPD, etc.) restent les nôtres, et la politique d'usage interdit l'usage de données personnelles sans consentement exigé par la loi. | Prohibited Use Policy                      |
| Durée de conservation du niveau gratuit | **Non trouvée.** Aucune durée n'est indiquée pour le contenu du niveau gratuit.                                                                                                                                                                                                    | Unpaid Services                            |
| Documents liés                          | La politique d'usage interdit, les conditions Google API, un avenant de traitement des données (processeur) pour le niveau payant, des conditions contrôleur-contrôleur, les conditions Google Cloud.                                                                              | Plusieurs                                  |

**Politique d'usage interdit, points utiles.** Elle interdit de faciliter l'automutilation, de revendiquer à tort une expertise (santé, finance, droit) pour tromper, de prendre des décisions automatisées à fort impact sans supervision humaine dans des domaines à risque, et d'utiliser des données personnelles sans le consentement exigé. Elle ne contient pas de règle générale sur les mineurs et ne parle pas nommément de santé mentale.

## 3. La phrase centrale : deux lectures

**Lecture étroite (la plus probable à mon avis, non prouvée).** La phrase décrit qui est le contractant et pourquoi il utilise le service : un développeur ou une entreprise qui construit un produit, et non un particulier qui utiliserait l'API comme un abonnement personnel. Elle n'interdit pas qu'une application destinée au public appelle l'API. Arguments : les mêmes conditions prévoient des applications mises à disposition d'utilisateurs, des règles par région, une règle sur les mineurs, et mentionnent les « utilisateurs finaux ».

**Lecture large.** L'API ne peut pas servir à fournir un service grand public. Notre application, destinée au public sur Android et iOS, serait alors hors du cadre de l'API Gemini « développeur ». Arguments : le mot « consumer » n'est pas défini, la phrase est courte et sans exception.

**Pourquoi je ne peux pas trancher.** Le terme n'est pas défini, la page ne dit rien du « particulier » ni du « foyer », et je n'ai pas pu lire les documents qui la précisent peut-être. Seule une réponse écrite de Google, ou un avis juridique, lèvera le doute.

## 4. Ce qui est vrai de notre application

- Application **grand public** sur Android et iOS, destinée aux adultes, **sans contrôle d'âge** aujourd'hui (la règle d'âge minimum n'est pas décidée).
- **Coaching de bien-être et de développement personnel**, non médical. Le produit ne pose pas de diagnostic, ne conseille pas sur la santé, l'argent ou le droit, et répond aux moments difficiles par un texte fixe, sans appeler le modèle.
- **Ce qui part chez Google, si l'IA est utilisée :** uniquement les messages de la conversation et les fiches de réponses en cours, jamais les autres objectifs, habitudes, tâches, bilans, nom ou e-mail.
- **Aucun appel réel n'a jamais été fait.** L'accès est fermé par défaut ; le niveau gratuit n'est ouvert qu'à une liste de comptes de test, avec des données fictives, après avis de test.
- **Marchés non décidés.** Si des utilisateurs sont dans l'Espace économique européen, en Suisse ou au Royaume-Uni, seul le niveau payant est permis.
- **Qui contractera chez Google** (vous à titre personnel, ou une société) n'est pas décidé.

## 5. Matrice de compatibilité

| Exigence                                    | Notre situation                                                                              | État                                              |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Usage professionnel, pas grand public       | Application grand public, contractant non défini                                             | **À clarifier, risque élevé**                     |
| 18 ans ou plus, pas de public mineur        | Adulte visé, aucun contrôle d'âge, règle non décidée                                         | **Risque**, dépend d'une décision légale          |
| EEE, Suisse, Royaume-Uni : payant seul      | Marchés non décidés, testeurs inconnus                                                       | **Bloquant pour le gratuit dans ces régions**     |
| Pas de données personnelles (gratuit)       | Test limité à des textes fictifs, avis de test                                               | Conforme par conception                           |
| Pas de conseil médical ou de santé mentale  | Règles du produit : pas de diagnostic, réponse fixe en cas de crise, avis « pas un médecin » | Compatible, **à surveiller** (objectifs de santé) |
| Politique d'usage interdit                  | Pas d'usage listé comme interdit                                                             | Compatible a priori                               |
| Responsabilité du contenu et de la sécurité | Sortie validée par le code, essais limités, texte de repli                                   | Compatible                                        |
| Informer les utilisateurs                   | Texte B et politique de confidentialité à écrire et à faire relire                           | **À faire** (bloqué par D7b)                      |
| Traitement de données payant                | Avenant de traitement à étudier, durée de journalisation inconnue                            | **À examiner**                                    |
| Durée de conservation du gratuit            | Non indiquée par Google                                                                      | **Inconnue**                                      |

## 6. Options

1. **Obtenir une confirmation écrite de Google** avant toute décision (questions en section 7). C'est la première étape quelle que soit la suite.
2. **Niveau payant (facturation Cloud).** Règle la question des données (pas d'amélioration des produits) et celle de l'EEE. Il ne règle **pas forcément** la phrase « pas d'usage grand public », qui figure dans les restrictions générales. À clarifier. Aucun changement de facturation sans votre accord écrit.
3. **Vertex AI sur Google Cloud.** Autre produit de Google, sous les conditions Cloud et un avenant de traitement des données, généralement la voie « entreprise ». Je n'ai **pas vérifié** s'il convient à une application grand public ni ce qu'il coûte : question pour Google.
4. **Un autre fournisseur de modèles.** Ses conditions devraient être lues de la même façon. Je ne les ai pas analysées.
5. **Pas d'IA pour les vrais utilisateurs.** L'application reste complète (questions simples, formulaire rapide, objectifs, habitudes, étapes, coach « bientôt disponible »). C'est la situation actuelle.

**Ma recommandation.** Garder l'option 5 pour les vrais utilisateurs. Poser les questions ci-dessous. Décider entre 2, 3 et 4 après réponse écrite. Ne rien tester en réel avant d'avoir répondu aux questions sur les testeurs (région, âge).

## 7. Questions précises à soumettre à Google

Chaque question est rédigée en anglais (pour l'envoi), avec sa traduction.

1. **Scope.** Does the sentence in "Use Restrictions" stating that AI Studio and the Gemini API are "for professional or business purposes, not for consumer use" prevent a developer or company from building a consumer-facing mobile application (free to download, distributed through app stores) that calls the Gemini API?
   _La phrase des « Use Restrictions » interdit-elle à un développeur ou une entreprise de créer une application mobile grand public qui appelle l'API Gemini ?_
2. **Meaning of "consumer use".** If building such an application is allowed, what exactly does "not for consumer use" restrict: the developer's own use of AI Studio and the API, or the end users' use of the developer's application?
   _Si c'est permis, que restreint « pas d'usage grand public » : l'usage du développeur ou celui des utilisateurs finaux de l'application ?_
3. **Paid and unpaid.** Does the answer differ between Unpaid Services and Paid Services (Cloud Billing)?
   _La réponse diffère-t-elle entre le gratuit et le payant ?_
4. **Product choice.** For a consumer application, is the Gemini Developer API the right product, or should we use Vertex AI on Google Cloud? Which terms and data-processing agreement apply to each?
   _Pour une application grand public, faut-il l'API Gemini ou Vertex AI ? Quelles conditions et quel avenant de traitement des données s'appliquent à chacun ?_
5. **Wellbeing coaching.** Is a non-medical personal-development and wellbeing coaching application permitted? How do the Disclaimers and the ban on clinical practice or medical advice apply to mental-health topics, and what safeguards does Google expect?
   _Un coaching de développement personnel non médical est-il permis ? Comment les mentions sur la santé mentale et l'avis médical s'appliquent-elles, et quelles garanties Google attend-elle ?_
6. **Developer duties to users.** What must we tell end users and what consent must we collect when their text is sent to Google? Which party is controller and which is processor under Paid Services?
   _Que devons-nous dire aux utilisateurs et quel consentement recueillir ? Qui est responsable de traitement et qui est sous-traitant ?_
7. **Retention and region.** For both tiers: how long are prompts and responses retained, for what purposes, and in which regions are they processed?
   _Pour les deux niveaux : durée de conservation, finalités et régions de traitement ?_
8. **Europe and UK.** For users in the EEA, Switzerland and the UK, please confirm that only Paid Services may be used, and whether any further terms must be signed.
   _Pour l'EEE, la Suisse et le Royaume-Uni : confirmer que seul le payant est permis et si d'autres conditions doivent être signées._
9. **Age.** Is an age self-declaration enough to meet the 18+ requirement for an API Client, or must we verify age? How is "likely to be accessed by individuals under 18" assessed for an app rated for adults?
   _Une déclaration d'âge suffit-elle pour l'exigence de 18 ans, ou faut-il la vérifier ? Comment est évalué « susceptible d'être utilisé par des moins de 18 ans » pour une application classée adulte ?_
10. **Closed testing.** Is a closed test with a small group of invited adult testers using only fictional data on the free tier considered "making API Clients available to users", in particular for testers in the EEA, Switzerland or the UK?
    _Un test fermé avec quelques adultes invités, avec des données fictives, au niveau gratuit, compte-t-il comme « mise à disposition d'utilisateurs », notamment dans l'EEE, en Suisse ou au Royaume-Uni ?_
11. **Developer-only testing.** May a developer use the free tier alone, with synthetic data and no end users, to test an application before launch?
    _Un développeur seul peut-il utiliser le gratuit, avec des données de synthèse, pour tester avant le lancement ?_
12. **Contracting party.** Can an individual developer contract for Paid Services and ship a commercial consumer application, or must the contracting party be a company?
    _Un développeur individuel peut-il souscrire au payant et publier une application commerciale grand public, ou faut-il une société ?_
13. **Safety.** Do our safety settings or our design (a fixed reply for crisis messages, with no model call) require any review or approval by Google?
    _Nos réglages de sécurité ou notre conception (réponse fixe pour les situations de crise, sans appel au modèle) nécessitent-ils une revue de Google ?_

**Questions pour votre conseil juridique (à part).** Quelle forme de contractant convient. Quelle règle d'âge minimum retenir. Comment rédiger la politique de confidentialité et le texte B. Si l'application doit déclarer l'usage de l'IA dans les fiches des boutiques.

## 8. Ce qui se passe en attendant

- **Aucun appel Gemini** ne sera fait, et la configuration (niveau, liste de comptes de test, clés) reste inchangée.
- Les tests de G2 continuent avec le **faux Gemini** local. L'écran de G3 pourra être construit et testé avec lui, sans appel réel.
- Le texte A (avis de test) n'est utilisé qu'après les vérifications ci-dessus : région et âge des testeurs, relecture des conditions par vous.
- Le texte B reste bloqué (D7b et revue juridique).
- Les supports de communication (boutiques, site) ne promettent pas l'IA tant que la question n'est pas réglée.

## 9. Ce que cela change pour le produit

- **G2 et G3** ne changent pas de code. Seul l'accès à l'IA réelle change : fermé pour les vrais utilisateurs.
- **Le chemin manuel devient le chemin principal** : « I already know what I want » et « Help me figure out what I want » fonctionnent avec des questions simples quand l'IA n'est pas disponible.
- **Le coach reste « bientôt disponible »** tant que la décision n'est pas prise.
- **Le plan de test réel (G5)** est suspendu jusqu'aux réponses de Google et aux décisions sur les testeurs.

## 10. Limites de cette analyse

- Lecture d'une extraction automatique des pages, et non d'une copie vérifiée. Les formulations exactes comptent : relisez-les.
- Je n'ai pas lu les documents liés (avenant de traitement, conditions Cloud, conditions Google API), ni les conditions de Vertex AI ou d'autres fournisseurs.
- Je ne connais ni le contractant, ni les marchés, ni les régions des testeurs.
- Ce n'est pas un avis juridique.
