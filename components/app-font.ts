import { Nunito_Sans } from "next/font/google";

/** The signed-in app's typeface; Chinese falls back to the system font. */
export const appFont = Nunito_Sans({
  subsets: ["latin", "latin-ext", "cyrillic"],
  variable: "--font-app",
  display: "swap",
});
