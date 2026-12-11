# Intendance · Gestion matériel

Prototype front-end pour l’intendance d’un club de football. Il couvre le suivi des stocks par emplacement, les réservations, les dotations aux équipes, les réparations et la traçabilité des mouvements. Les équipements et équipes préchargés servent à la démonstration.

## Démarrer le projet

Ouvrir le dossier contenant `package.json` dans VS Code, puis utiliser le terminal.

```bash
npm ci
npm run dev
```

Sous PowerShell, si `npm.ps1` est bloqué, utiliser `npm.cmd ci` et `npm.cmd run dev`. Ouvrir l’adresse affichée par Vite. La commande `npm run build` vérifie les types et produit la version compilée dans `dist`.

## Écrans

| Écran | Utilisation |
| --- | --- |
| Tableau de bord | Voir les quantités disponibles, les prêts en retard, les unités immobilisées et les derniers mouvements. |
| Inventaire | Créer une référence suivie par lot ou à l’unité. Ajuster le stock, transférer des unités entre emplacements, consulter la fiche matériel, filtrer, enregistrer des favoris et exporter en CSV. |
| Réservations | Réserver sur un créneau et un emplacement, consulter l’agenda par date, annuler ou confirmer un retrait pour créer le prêt. |
| Prêts et retours | Attribuer une quantité à une équipe avec un responsable et une échéance. Enregistrer un retour partiel ou complet et distinguer le matériel en bon état, abîmé ou déclaré perdu. |
| Maintenance | Immobiliser des unités en indiquant le problème. Renseigner le travail effectué avant la remise en service. |
| Historique | Rechercher par matériel ou par détail et filtrer par type d’opération. |

## Règles de gestion

- Le stock libre aujourd’hui tient compte des prêts en cours, de la maintenance et des réservations du jour. Un transfert change la répartition des unités entre emplacements et conserve le total de la référence.
- Les dates de retrait et de retour sont incluses. Les prêts à jour sont comptés jusqu’à leur échéance. Un prêt en retard reste indisponible jusqu’au retour. Le retrait d’une réservation contrôle de nouveau le stock physique.
- Un retour est limité au solde du prêt. Le matériel abîmé passe en maintenance. Le matériel déclaré perdu est décompté du stock. Les unités non traitées restent dues.
- Une référence interne est unique. Pour archiver une référence, il faut terminer les prêts et interventions, puis traiter les réservations actives.
- Les modifications sont sauvegardées dans le navigateur. Les inventaires de la version précédente sont repris si le projet est servi à la même adresse dans le même navigateur.

## Démonstration avec Julien

1. Ouvrir le tableau de bord et consulter un stock faible.
2. Créer une référence de 20 ballons au local principal et en transférer 6 vers le local annexe.
3. Réserver 10 ballons du local principal pour les U17 à partir d’aujourd’hui. Une réservation simultanée de 5 ballons au même endroit doit être refusée.
4. Confirmer le retrait puis saisir 8 unités en bon état, 1 abîmée et 1 déclarée perdue.
5. Vérifier le total de 19 unités, l’intervention de maintenance, le journal et l’export filtré par emplacement.

## Périmètre du prototype

Vue 3, TypeScript, Tailwind CSS et Vite. Les règles de stock et le stockage sont dans `src/club.ts`. L’interface d’inventaire est dans `src/InventoryView.vue` et les parcours de gestion dans `src/App.vue`.

Le stockage local convient à une démonstration sur un poste. Pour un usage en club avec plusieurs collaborateurs, la suite consiste à relier le front à une API, centraliser les données, attribuer des droits et ajouter les sauvegardes. Le journal local sert à démontrer la traçabilité des parcours.
