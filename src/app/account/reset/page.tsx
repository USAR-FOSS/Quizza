import { Suspense } from "react";
import { ResetForm } from "@/components/auth/recovery-forms";
import { Room } from "@/components/site/page";

export const metadata = { title: "Choose a new password - quizza" };

async function Inner({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <ResetForm token={(await searchParams).token ?? ""} />;
}

export default function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (<Room peek="thinking"><Suspense><Inner searchParams={searchParams} /></Suspense></Room>);
}
