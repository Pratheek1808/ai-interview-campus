import { requireUser } from "@/lib/auth";
import PracticeSetup from "./practice-setup";

export default async function PracticePage() {
  const user = await requireUser("student");
  return <PracticeSetup hasResume={!!user.resume_json} />;
}
