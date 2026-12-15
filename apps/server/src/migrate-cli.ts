/** Kör migreringar från kommandoraden: npm run db:migrate */
import { migrate } from './migrate';
const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL saknas'); process.exit(1) }
migrate(url).then((a) => console.log(a.length ? `Körde: ${a.join(', ')}` : 'Databasen är redan uppdaterad.')).catch((e) => { console.error(e); process.exit(1) });
