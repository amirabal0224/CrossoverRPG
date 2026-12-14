# CrossoverRPG

CrossoverRPG is a browser-based, turn-based RPG with polished 2D pixel art inspired by old-school RPGs. Players build teams of heroes and villains from different worlds and see how their signature abilities work together. Team roles include physical and magic attackers, physical and magic tanks, buffers, and healers.

## Game scope

- **Story and exploration.** Follow the story through chapters and encounter enemies while exploring the open world and dungeons.
- **Summoning and party building.** Spend summon currency on banners for characters of different rarities. Banners support single pulls and 10-pulls. Build a party around character abilities and roles.
- **Dungeons and raids.** Farm gear in dungeons to improve character stats. Take well-built parties into especially challenging raids for substantial rewards.
- **Tower.** Climb through successive floors until the party is wiped out. The weekly leaderboard ranks players by their highest floor reached and awards better rewards for higher ranks.

## Current status

The game concept and first milestone are confirmed. The repository is in initial setup. A playable build and development commands are pending selection of the browser game stack.

## Next up

The first playable milestone is the tutorial through the handoff into Chapter 1.

1. Start near the end of the story with a fully built party of highest-rarity characters. Win introductory turn-based battles, move around the map, and learn how encounters work in dungeons and the open world.
2. Face a major story villain who wipes the party in a scripted defeat. The goddess of the realm rescues the player and leads them into their first summon.
3. Make a rerollable 10-pull with a guaranteed highest-rarity character. The player can reroll before accepting a result so they can start with a favorite.
4. Learn party building using the recruited characters and enter Chapter 1, where more tutorials follow as the story progresses.

## Repository layout

| Path | Purpose |
| --- | --- |
| `scripts/` | Development and project utility scripts |
| `assets/art/` | Pixel art, sprites, tiles, backgrounds, and interface art |
| `assets/audio/sfx/` | Sound effects |
| `assets/audio/music/` | Music |
| `plans/` | Local planning notes and implementation plans, ignored by Git |
| `Scope/` | Local agent notes, prompts, handoffs, and other agent materials, ignored by Git |

## Development workflow

Use GitHub to track development and Agent Skills to guide the work. The repository owner makes all commits manually. Keep detailed plans under `plans/` and update the status above as milestones progress.

Use `.env` for local secret values and `.env.example` to document the variables a developer needs. For a fresh checkout, copy `.env.example` to `.env` when local configuration is needed. Any secret used by the game belongs in server-side configuration.
