import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Há um APK Android publicado no painel (Admin > App Android)? */
export function useApkAvailable(): boolean {
  const q = useQuery({
    queryKey: ["app-setting", "apk_url"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_settings")
        .select("setting_value")
        .eq("setting_key", "apk_url")
        .maybeSingle();
      if (error) throw error;
      return !!data?.setting_value?.trim();
    },
  });
  return q.data === true;
}
