"use client"
import { useEffect, useRef } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { signin, signup, initiateGoogleLogin } from "@/actions/user";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";

function AuthForm({
    isSignin
}: { isSignin: boolean }) {

    const router = useRouter();

    useEffect(() => {
        const error = new URLSearchParams(window.location.search).get('error');
        if (error === 'google-unavailable') toast.error('Google sign-in is not set up on this server');
        if (error === 'google-failed') toast.error('Google sign-in failed');
    }, []);

    const refInputArr = useRef<HTMLInputElement[] | null[]>(Array(isSignin ? 2 : 3).fill(0));
    async function handleSubmit() {
        if (isSignin) {
            const email = refInputArr.current[0]?.value;
            const password = refInputArr.current[1]?.value;
            if (!email || !password) {
                toast.error('Enter your email and password')
                return;
            }
            const response = await signin({
                email,
                password
            })
            if (response) {
                router.push('/draw');
            }
        } else {
            const name = refInputArr.current[0]?.value;
            const email = refInputArr.current[1]?.value;
            const password = refInputArr.current[2]?.value;
            if (!email || !password || !name) {
                toast.error('Enter your name, email and password')
                return;
            }
            const response = await signup({
                name,
                email,
                password
            })
            if (response) {
                router.push('/draw');
            }
        }
    }
    return (
        <div className='flex min-h-screen items-center justify-center'>
            <div className={'bg-zinc-950 border border-zinc-800 rounded p-10 space-y-3 text-white'}>
                <div className='text-center'>
                    {isSignin ? 'Sign in' : 'Sign up'}
                </div>
                <div className="flex justify-center gap-2 mb-4">
                    {isSignin ? (
                        <Button variant="outline" className="hover:bg-cyan-700 transition-colors" onClick={() => router.push('/signup')}>Go to Sign up</Button>
                    ) : (
                        <Button variant="outline" className="hover:bg-cyan-700 transition-colors" onClick={() => router.push('/signin')}>Go to Sign in</Button>
                    )}
                </div>
                <form
                    className={`flex flex-col  gap-y-3`}
                    onSubmit={e => { e.preventDefault(); void handleSubmit(); }}
                >
                    {!isSignin && <Input ref={e => { refInputArr.current[0] = e }} type="text" placeholder="Name" />}
                    <Input ref={e => { refInputArr.current[isSignin ? 0 : 1] = e }} type="email" autoComplete="email" placeholder="Email" />
                    <Input ref={e => { refInputArr.current[isSignin ? 1 : 2] = e }} type="password" autoComplete={isSignin ? "current-password" : "new-password"} placeholder="Password" />
                    <div className="flex justify-center">
                        <Button type="submit">Submit</Button>
                    </div>
                </form>

                {/* Divider */}
                <div className="flex items-center gap-3 my-4">
                    <div className="flex-1 h-px bg-zinc-700"></div>
                    <span className="text-zinc-400 text-sm">or</span>
                    <div className="flex-1 h-px bg-zinc-700"></div>
                </div>

                {/* Google OAuth Button */}
                <Button
                    variant="outline"
                    className="w-full flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors"
                    onClick={() => initiateGoogleLogin()}
                >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    Sign in with Google
                </Button>
            </div>
        </div>
    )
}

export default AuthForm;