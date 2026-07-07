import AuthForm from "../auth-form";

export default function LoginPage() {
  return (
    <AuthForm
      title="Log in"
      subtitle="Placement officers and students log in here."
      endpoint="/api/auth/login"
      submitLabel="Log in"
      fields={[
        { name: "email", label: "Email", type: "email", placeholder: "you@college.edu" },
        { name: "password", label: "Password", type: "password" },
      ]}
    />
  );
}
