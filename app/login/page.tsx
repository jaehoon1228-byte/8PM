import LoginForm from "@/components/LoginForm";

export default async function Home() {
    return (
        <main className="flex min-h-screen items-center justify-center app-canvas p-4 transition-colors">
            <LoginForm />
        </main>
    );
}
