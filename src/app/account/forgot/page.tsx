import { ForgotForm } from "@/components/auth/recovery-forms";
import { Navbar } from "@/components/site/navbar";

export default function Page() {
  return (<><Navbar /><main className="flex flex-1 items-center justify-center px-5 py-12"><ForgotForm /></main></>);
}
