// Donne le rôle de gérant à un compte existant (et le valide).
// Utile pour le tout premier gérant, puisque seul un gérant peut valider des comptes.
//
//   npm run make-admin -- "Nom d'utilisateur"

import pool, { initDatabase } from './database';

const main = async () => {
  const username = process.argv.slice(2).join(' ').trim();
  if (!username) {
    console.error('Usage : npm run make-admin -- "nom d\'utilisateur"');
    process.exit(1);
  }

  await initDatabase();
  const result = await pool.query(
    'UPDATE users SET is_admin = TRUE, approved = TRUE WHERE username = $1 RETURNING id, username',
    [username]
  );
  if (result.rows.length === 0) {
    console.error(`Aucun compte « ${username} »`);
    process.exitCode = 1;
  } else {
    console.log(`« ${result.rows[0].username} » est maintenant gérant`);
  }
  await pool.end();
};

main().catch(async error => {
  console.error(error);
  await pool.end();
  process.exit(1);
});
