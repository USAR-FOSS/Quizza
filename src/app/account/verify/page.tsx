import { Suspense } from "react";
import { VerifyForm } from "@/components/auth/recovery-forms";
import { Navbar } from "@/components/site/navbar";

async function Inner({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <VerifyForm token={(await searchParams).token ?? ""} />;
}

export default function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (<><Navbar /><main className="flex flex-1 items-center justify-center px-5 py-12"><Suspense><Inner searchParams={searchParams} /></Suspense></main></>);
}
