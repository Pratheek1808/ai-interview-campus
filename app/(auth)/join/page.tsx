import AuthForm from "../auth-form";

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;
  return (
    <AuthForm
      title="Join your institution"
      subtitle="Use the invite code shared by your placement cell."
      endpoint="/api/auth/join"
      submitLabel="Create student account"
      fields={[
        { name: "code", label: "Invite code", placeholder: "e.g. AB12CD34", defaultValue: code },
        { name: "name", label: "Full name" },
        { name: "email", label: "College email", type: "email" },
        { name: "roll", label: "Roll number" },
        { name: "password", label: "Password", type: "password" },
      ]}
    />
  );
}
