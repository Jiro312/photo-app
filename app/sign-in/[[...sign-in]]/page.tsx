import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { SignIn } from "@clerk/nextjs";

export default async function SignInPage() {
  const { userId } = await auth();
  if (userId) redirect("/");

  return (
    <div
      className="flex items-center justify-center"
      style={{ minHeight: "calc(100dvh - 44px - env(safe-area-inset-top) - 49px - env(safe-area-inset-bottom))" }}
    >
      <SignIn />
    </div>
  );
}
