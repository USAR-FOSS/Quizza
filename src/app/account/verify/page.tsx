import { Suspense } from "react";
import { VerifyForm } from "@/components/auth/recovery-forms";
import { Room } from "@/components/site/page";

export const metadata = { title: "Confirm your email - quizza" };

async function Inner({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <VerifyForm token={(await searchParams).token ?? ""} />;
}

export default function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (<Room peek="thinking"><Suspense><Inner searchParams={searchParams} /></Suspense></Room>);
}
