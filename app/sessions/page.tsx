import { Suspense } from "react";
import Link from "next/link";
import { SessionsClient } from "./sessions-client";
import { SessionsFallback } from "./sessions-fallback";
import { AccountAvatar } from "../account-avatar";

export default function SessionsPage() {
  return <main className="workspace-page"><header className="workspace-topbar"><Link className="wordmark" href="/">who&apos;s reading<span>?</span></Link><div className="topbar-right"><span className="hello-name">A good day for a chapter.</span><AccountAvatar/></div></header><Suspense fallback={<SessionsFallback/>}><SessionsClient/></Suspense></main>;
}
