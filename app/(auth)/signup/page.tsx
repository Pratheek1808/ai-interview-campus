import AuthForm from "../auth-form";

export default function SignupPage() {
  return (
    <AuthForm
      title="Set up your institution"
      subtitle="Create the placement-cell admin account and your institution."
      endpoint="/api/auth/signup"
      submitLabel="Create institution"
      fields={[
        { name: "institution", label: "Institution name", placeholder: "ABC College of Engineering" },
        { name: "name", label: "Your name", placeholder: "Placement Officer" },
        { name: "email", label: "Email", type: "email" },
        { name: "password", label: "Password", type: "password" },
      ]}
    />
  );
}
