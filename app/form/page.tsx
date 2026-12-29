import { FORM_TITLE_COPY } from "@/lib/domain";
import { ContributorForm } from "./contributor-form";

export default function FormPage() {
  return (
    <main>
      <h1>{FORM_TITLE_COPY}</h1>
      <ContributorForm />
      <p>
        <a href="/">กลับไปเลือกอาหาร</a>
      </p>
    </main>
  );
}
