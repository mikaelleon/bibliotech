import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { Wordmark } from "@/components/wordmark";

export const metadata = { title: "Reset your password" };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  const { expired } = await searchParams;
  return (
    <main className="mx-auto max-w-sm px-4 pt-12 pb-16 md:pt-16">
      <Wordmark />
      <ForgotPasswordForm expired={expired === "1"} />
    </main>
  );
}
