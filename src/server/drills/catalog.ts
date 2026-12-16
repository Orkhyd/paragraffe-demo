import { countWords, normalizeIpa } from "../../shared/scoring";
import type { Drill } from "../../shared/types";

const SOURCES: readonly Omit<Drill, "wordCount">[] = [
  {
    id: "house-on-the-hill",
    title: "The house on the hill",
    trapFamily: "th",
    targetSounds: ["θ", "ð", "h"],
    paragraph:
      "Nobody thought the old house on the hill would hold another winter. Its northern wall was leaning, and both chimneys had lost their bricks to the wind. Then Heather came home from the south with three brothers, a box of tools and nothing else. They worked through the cold months together. By the end of March, the roof was straight and there was smoke above it.",
  },
  {
    id: "thirty-three-things",
    title: "Thirty-three things",
    trapFamily: "th",
    targetSounds: ["θ", "ð"],
    paragraph:
      "My grandfather kept thirty-three things on the shelf above his bath. There was a thimble, a length of thick leather, a broken thermometer and the tooth of some northern animal. Neither my mother nor her brother knew where they had come from. On his birthday I asked him. He thought for a moment, then said that each thing was worth nothing, and that together they were the truth about his youth.",
  },
  {
    id: "half-past-eight",
    title: "Half past eight",
    trapFamily: "h",
    targetSounds: ["h"],
    paragraph:
      "Helen hated hurrying, so she had her coat on by half past eight. Her husband was still hunting for his hat behind the kitchen door. Outside, a heavy hush hung over the whole street. An hour later they had reached the top of the hill, hot, hungry and happy. He held out his hand to help her over the gate. Who, he asked, had hidden the honey sandwiches?",
  },
  {
    id: "sheep-on-the-evening-ship",
    title: "Sheep on the evening ship",
    trapFamily: "i-vowel",
    targetSounds: ["ɪ", "iː"],
    paragraph:
      "Each spring, six hundred sheep leave the island on the evening ship. They need to be fit, clean and still before the gate is lifted. Phil leads them in; his sister Jean keeps the list. If it is windy, the trip can feel endless, and the sheep slip on the steel deck. By morning the green fields appear. The animals eat, the children sleep, and the ship is given a quick rinse.",
  },
  {
    id: "seat-by-the-window",
    title: "A seat by the window",
    trapFamily: "i-vowel",
    targetSounds: ["iː", "ɪ"],
    paragraph:
      "Is this seat free? I will sit here, if you agree, and leave the bigger seat to your little sister. The trip to the beach is cheap this week, but the train is filled with people. I can see a thin strip of sea between the buildings. Give me a minute to fix this window, please. It sticks in the heat, and we need to breathe.",
  },
  {
    id: "photographers-hotel",
    title: "The photographer's hotel",
    trapFamily: "stress",
    targetSounds: ["ˈ"],
    paragraph:
      "The photographer arrived at the hotel on a Saturday in January. She had a comfortable apartment, an enormous umbrella and a photograph of the original building. The manager described its history: a musician had designed the balcony, and a famous politician had developed the garden. Photography, she said, is mostly patience. On Wednesday the weather finally became interesting, and she hurried to the cathedral with her camera.",
  },
  {
    id: "necessary-decision",
    title: "A necessary decision",
    trapFamily: "stress",
    targetSounds: ["ˈ"],
    paragraph:
      "The committee needed an important decision before the economy became a political problem. An economist presented the analysis; a colleague from the university suggested an alternative. Nobody was certain. The director listened carefully, then asked a simple question about the calendar. How many families would this affect in October? After a considerable silence, they agreed to postpone the development and to explain the reason in public.",
  },
  {
    id: "what-the-gardener-finished",
    title: "What the gardener finished",
    trapFamily: "ed",
    targetSounds: ["t", "d", "ɪd"],
    paragraph:
      "She walked to the far wall, stopped, and looked at the bed she had planted in April. Rain had soaked the soil and washed the path. She cleaned her tools, trimmed the hedge and pulled the weeds that had crowded the roses. A neighbour waited at the gate and talked while she worked. When the light faded, she closed the shed, counted the pots and wanted nothing more than tea.",
  },
  {
    id: "road-to-the-river",
    title: "The road to the river",
    trapFamily: "r",
    targetSounds: ["ɹ"],
    paragraph:
      "Rain ran down the narrow road and turned the river brown. Robert drove slowly, reading every sign, while Laura tried to remember the correct turning. They crossed a red bridge, then a railway, and arrived at a very quiet farm. Three brown horses raised their heads. The road was wrong, of course, but the bread from the farmer's kitchen was fresh, and nobody was in a great hurry to return.",
  },
  {
    id: "still-cold-world",
    title: "A still, cold world",
    trapFamily: "dark-l",
    targetSounds: ["ɫ"],
    paragraph:
      "The lake was still, and the whole world felt cold and small. Paul pulled his old wool coat around him and followed the trail to the mill. A bell called from the school on the hill. Snow would fall before nightfall; he could smell it. He filled a bottle at the well, told himself a tale about wolves, and walked until the last field was pale and silent.",
  },
];

export const DRILLS: readonly Drill[] = SOURCES.map((source) => ({
  ...source,
  targetSounds: source.targetSounds.map(normalizeIpa),
  wordCount: countWords(source.paragraph),
}));

export function findDrill(id: string | null): Drill | null {
  return DRILLS.find((drill) => drill.id === id) ?? null;
}
