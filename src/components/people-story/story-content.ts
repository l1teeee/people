export type StoryClip = { tracksUrl: string; chunks: readonly string[] };

export const STORY_CLIPS: readonly StoryClip[] = [
  {
    tracksUrl: "/media/crossing.tracks.json",
    chunks: [
      "Every",
      "stranger",
      "here",
      "carries",
      "a story",
      "the city",
      "will",
      "never",
      "hear",
      "out",
      "loud.",
    ],
  },
  {
    tracksUrl: "/media/station.tracks.json",
    chunks: [
      "Between",
      "trains",
      "and",
      "goodbyes,",
      "each",
      "footstep",
      "writes",
      "a line",
      "nobody",
      "gets to",
      "read.",
    ],
  },
];
