export type RequestExample = {
  id: string;
  label: string;
  text: string;
};

export const BAKERY_REQUEST =
  "Hi! I need a website for my bakery, something modern and simple. Should have our menu and a way for people to order cakes. Maybe a blog later. No need for a mobile app. Can you finish before our launch on 15 Jan? Budget is flexible.";

export const EXAMPLES: RequestExample[] = [
  {
    id: "bakery",
    label: "Bakery website",
    text: BAKERY_REQUEST,
  },
  {
    id: "vague",
    label: "Short & vague",
    text: "Build a modern website quickly",
  },
  {
    id: "ecommerce",
    label: "Clothing store",
    text: "We need an e-commerce website for a clothing store with online payments and 20 products. Deadline is end of month, budget is 30000.",
  },
  {
    id: "hinglish",
    label: "Gym (Hinglish)",
    text: "Bhai mujhe ek simple website chahiye jaldi, mera gym ka, timings aur fees dikhane ke liye. Kal tak ho jaye toh best. Budget zyada nahi hai.",
  },
];
