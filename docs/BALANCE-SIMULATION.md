# ELAH balance simulation — bot/model evidence only

Date: 2026-12-23 · Command: `npm run test:balance`

This is a deterministic model, not a human playtest. Book I chapters are bespoke flows previously bot-won; human balance remains pending. Books II–III use actual stage compositions, boss profiles and difficulty multipliers.

## Difficulty averages (Books II–III)

- story: avg modelled clear 79s, pressure 0.85
- warrior: avg modelled clear 89s, pressure 1.34
- mighty: avg modelled clear 95s, pressure 1.83

## Books II–III (Warrior)

| Run | Chapter | Objective | Enemies | Model seconds | Pressure | Verdict |
|---:|---|---|---:|---:|---:|---|
| 13 | Moses | protect | 12 | 82 | 1.3 | ok |
| 14 | The Red Sea | hold | 13 | 97 | 1.44 | ok |
| 15 | Sinai Storm | hold | 13 | 94 | 1.42 | ok |
| 16 | Jordan Flood | protect | 12 | 82 | 1.3 | ok |
| 17 | Ai Ambush | ambush | 12 | 85 | 1.31 | ok |
| 18 | Gibeon | assault | 13 | 90 | 1.37 | ok |
| 19 | Caleb | assault | 13 | 96 | 1.39 | ok |
| 20 | Jonathan | ambush | 12 | 82 | 1.3 | ok |
| 21 | Adullam Defence | hold | 13 | 94 | 1.42 | ok |
| 22 | Keilah | protect | 12 | 85 | 1.31 | ok |
| 23 | Ziklag | assault | 13 | 90 | 1.37 | ok |
| 24 | Jehoshaphat | hold | 13 | 97 | 1.44 | ok |
| 25 | Elisha at Dothan | protect | 13 | 84 | 1.27 | ok |
| 26 | Esther | protect | 13 | 84 | 1.27 | ok |
| 27 | Nehemiah | hold | 14 | 96 | 1.39 | ok |
| 28 | The Fiery Furnace | hold | 14 | 99 | 1.4 | ok |
| 29 | Ezekiel | assault | 14 | 90 | 1.31 | ok |
| 30 | Jonah to Nineveh | ambush | 13 | 84 | 1.27 | ok |
| 31 | Peter in Prison | ambush | 14 | 91 | 1.31 | ok |
| 32 | Paul Shipwrecked | protect | 14 | 91 | 1.31 | ok |
| 33 | Paul at Ephesus | ambush | 14 | 91 | 1.31 | ok |
| 34 | Stephen | endurance | - | 50 | 1.1 | endurance |
| 35 | Seven Churches | hold | 15 | 102 | 1.41 | ok |
| 36 | New Jerusalem | hold | 15 | 106 | 1.42 | ok |

## Endless variants, waves 1–10 model

- laststand: 99 enemies, 13765 total HP, allies 2, score x1
- adullam: 99 enemies, 16647 total HP, allies 3, score x1.1
- valley: 99 enemies, 12902 total HP, allies 2, score x1.05
- lions: 99 enemies, 27775 total HP, allies 0, score x1.35 · non-combat endurance
- jericho: 99 enemies, 15843 total HP, allies 3, score x1.15
- dagon: 99 enemies, 16972 total HP, allies 0, score x1.2

## Audit fixes from this pass
- Books II–III no longer share one identical stage composition: protect/hold/ambush/assault/endurance objectives have distinct compositions and stage-2 rules.
- Chapter boss kind now selects a boss profile (captain/Chedorlaomer/Egyptian/Goliath-class) instead of always using captain stats.
- Growth bosses call guard adds at 67% HP, in addition to existing phase behaviour.
- Difficulty options: Story/Warrior/Mighty change damage taken/dealt only; unlocks/progress unchanged.

## Honest gate
Human beta must still judge fairness, readability and fun. Do not tune solely from this model.
