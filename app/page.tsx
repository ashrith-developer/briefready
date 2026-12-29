import { Workspace } from "@/components/Workspace";
import { aiKey } from "@/lib/ai";

export const dynamic = "force-dynamic";
export default function Page() { return <Workspace aiOn={Boolean(aiKey())} />; }
