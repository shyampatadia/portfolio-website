// Logos for skills that Simple Icons no longer serves (Microsoft, AWS, OpenAI and others were removed).
// Every URL below was checked to return an SVG. Generic ideas get a plain icon rather than a vendor's
// logo, so "LLMs" never claims a brand it isn't. Anything not listed falls back to the shared SkillIcon.
import { useState } from "react";
import { BarChart3, BrainCircuit, Database, MessageSquareText, Server, Sparkles, Webhook } from "lucide-react";
import { SkillIcon } from "@/components/SkillIcon";

const DEVICON = "https://cdn.jsdelivr.net/gh/devicons/devicon@2.18.0/icons/";
const LOBE = "https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.106.0/icons/";

const LOGO_URLS = {
  "Bash / PowerShell": `${DEVICON}powershell/powershell-original.svg`,
  Bash: "https://cdn.simpleicons.org/gnubash",
  CrewAI: `${LOBE}crewai-color.svg`,
  Azure: `${DEVICON}azure/azure-original.svg`,
  "Azure DevOps": `${DEVICON}azuredevops/azuredevops-original.svg`,
  AWS: `${LOBE}aws-color.svg`,
  "SQL Server": `${DEVICON}microsoftsqlserver/microsoftsqlserver-original.svg`,
  DynamoDB: `${DEVICON}dynamodb/dynamodb-original.svg`,
  Playwright: `${DEVICON}playwright/playwright-original.svg`,
  "Claude Code": `${LOBE}claudecode-color.svg`,
  Codex: `${LOBE}codex-color.svg`,
  "Hermes Agent": `${LOBE}nousresearch.svg`,
  n8n: "https://cdn.simpleicons.org/n8n",
  "Next.js": "https://cdn.simpleicons.org/nextdotjs",
  WinAppDriver: `${DEVICON}windows11/windows11-original.svg`,
};

const GENERIC = {
  "LLMs & VLMs": Sparkles,
  LLMs: Sparkles,
  "AI/ML": Sparkles,
  "Vector Databases": Database,
  "BERT / NLP": MessageSquareText,
  BERT: MessageSquareText,
  SLURM: Server,
  "REST APIs": Webhook,
  "Power BI": BarChart3,
  Tableau: BarChart3,
  Mem0: BrainCircuit,
};

export function SkillLogo({ label }) {
  const [failed, setFailed] = useState(false);
  const url = LOGO_URLS[label];
  const Generic = GENERIC[label];
  if (url && !failed) return <span className="tool-icon" aria-hidden="true"><img src={url} alt="" loading="lazy" onError={() => setFailed(true)} /></span>;
  if (Generic) return <span className="tool-icon is-generic" aria-hidden="true"><Generic /></span>;
  return <SkillIcon label={label} className="tool-icon" />;
}
