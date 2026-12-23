import { ForgotForm } from "@/components/auth/recovery-forms";
import { Room } from "@/components/site/page";

export const metadata = { title: "Reset your password - quizza" };

export default function Page() {
  return (<Room peek="thinking"><ForgotForm /></Room>);
}
