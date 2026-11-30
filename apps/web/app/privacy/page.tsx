import { PolicyPage } from "../../components/policy-page";
import { PRIVACY } from "../../lib/policies";

export const metadata = { title: "개인정보처리방침 · text42" };

export default function PrivacyPage() {
  return <PolicyPage policy={PRIVACY} />;
}
