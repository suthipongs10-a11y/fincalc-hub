import { installKit } from '@/config/meta';

/**
 * Every test file gets the kit configured, the same way the game does at boot.
 *
 * Registering here rather than in each test means a test can import a kit
 * system directly and still see Sky Climber's reward tables and mission pools —
 * and it means a test cannot accidentally pass against the kit's placeholders.
 */
installKit();
