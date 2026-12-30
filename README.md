# Appart by Japhet — site vitrine

Site statique, en français, conçu pour présenter les appartements, terrains et locations de voitures d'Appart by Japhet à Adidogomé Awatamé (Lomé).

## Démarrage

Le site n'a aucune dépendance à installer : ouvrez simplement `index.html` dans un navigateur moderne ou publiez le dossier sur Vercel, Netlify ou un hébergeur web classique.

## Personnalisation essentielle avant publication

- Le logo officiel est inclus dans `assets/appart-by-japhet-logo.jpg` et s'affiche dans l'en-tête ainsi que le pied de page.
- Les trois vidéos YouTube fournies sont déjà intégrées et se lisent directement dans le site : présentation de l'appartement en haut de page, visite pièce par pièce, puis présentation voiture.
- Remplacez les images d'exemple Unsplash par les photos réelles de vos biens.
- Ajoutez vos prix, disponibilités et fiches détaillées lorsque vous les communiquez.

## Contact et discussion administrateur

- Tous les formulaires créent un message prérempli dans WhatsApp avec le numéro `+228 72 18 41 39`.
- Le bouton de discussion ouvre également WhatsApp ; c'est une messagerie directe avec l'administrateur, sans exposer de mot de passe ou base de données.
- L'adresse e-mail affichée est `appartbyjaphet@gmail.com`.

## Publication sur Vercel

1. Créez un dépôt GitHub et ajoutez ce dossier.
2. Importez le dépôt dans Vercel.
3. Vercel reconnaît automatiquement le site statique et le publie.

Le site n'utilise ni base de données ni serveur. Si vous souhaitez une messagerie enregistrée sur le site (historique des discussions, réponses depuis un tableau de bord, comptes utilisateurs), il faudra ajouter un backend sécurisé.

## Fiches des logements et version anglaise

Les pages des dossiers `logement/` et `en/`, ainsi que `sitemap.xml` et `robots.txt`, sont fabriquées à partir de `index.html`. Ne les modifiez pas à la main : après un changement dans `index.html`, lancez `node outils/generer-pages.mjs`. Les traductions sont dans `outils/traductions-en.json` ; la commande signale les textes qui n'ont pas encore de traduction.

Les prix et la disponibilité viennent de l'espace admin : aucune page n'est à refaire quand ils changent.
