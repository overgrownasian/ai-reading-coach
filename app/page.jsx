import { passages } from "@/data/passages";
import { ReadingCoachApp } from "@/components/reading-coach-app";

export default function HomePage() {
  return <ReadingCoachApp passages={passages} />;
}
