import { PolicyPage } from "../../components/policy-page";
import { TERMS } from "../../lib/policies";

export const metadata = { title: "이용약관 · text42" };

export default function TermsPage() {
  return <PolicyPage policy={TERMS} />;
}
