/** Words rather than pictures, so they read from the back of a hall and in every font. */
export const REACTIONS = ["Yes!", "Ouch", "Wow", "Too fast"] as const;
export type Reaction = (typeof REACTIONS)[number];
