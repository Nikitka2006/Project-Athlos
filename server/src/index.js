// Точка входа: npm start
import { createApp } from './app.js';
import { config } from './config.js';
import { createRepo } from './repo/index.js';

if (config.secret === 'dev-secret-change-me') {
  console.warn('Внимание: используется секрет по умолчанию. В рабочей среде задайте переменную ATHLOS_SECRET.');
}

const repo = await createRepo(config);
const server = createApp({ repo, config });
server.listen(config.port, () => {
  console.log(`Сервер Athlos: http://localhost:${config.port}  (хранилище: ${repo.kind})`);
  console.log(`Сотрудники для входа: ${config.demoStaff.map(s => s.email).join(', ')} (пароли — в README)`);
});

const stop = async () => { server.close(); await repo.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
