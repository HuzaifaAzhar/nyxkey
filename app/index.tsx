import { useAuth } from "@/contexts/auth-context";
import { Redirect } from "expo-router";

export default function Index() {
  const { isAuthenticated } = useAuth();
  return <Redirect href={isAuthenticated ? "/vault" : "/auth"} />;
}
