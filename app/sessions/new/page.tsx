import Link from "next/link";
import { CreateSessionForm } from "./create-session-form";

export default function NewSessionPage() {
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="wordmark" href="/">who&apos;s reading<span>?</span></Link><Link className="back-link" href="/sessions">← All sessions</Link></header><div className="page-content narrow-content"><div className="eyebrow"><span className="sun-dot"/> SET THE FIRST PAGE</div><h1>Let’s read<br/><em>something good.</em></h1><p className="form-lede">Add a book and its chapters. Your reading session will be ready for everyone to join.</p><CreateSessionForm/></div></main>;
}
