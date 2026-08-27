/**
 * Showcase seeds for the watch-the-bot demo.
 *
 * The simulation is deterministic, so a seed is a reproducible run. These are
 * the seeds the expert policy measured at 850 m or more within 95 seconds,
 * picked out of 900 candidates. A median expert run dies around 310 m, still in
 * the forest, which demonstrates nothing about what the upper biomes look like.
 *
 * The bot gets no advantage on them — same policy, same physics, same rules a
 * player has. It is a good level, not a rigged one.
 */
export const DEMO_SEEDS = [16, 658, 405, 301, 329, 565, 384, 789, 813, 691, 155, 158] as const;
