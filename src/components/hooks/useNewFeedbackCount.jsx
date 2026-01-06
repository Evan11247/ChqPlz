import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

export function useNewFeedbackCount() {
  return useQuery({
    queryKey: ["newFeedbackCount"],
    queryFn: async () => {
      const items = await base44.entities.CustomerFeedback.filter({ status: "new" });
      return items.length;
    },
    refetchInterval: 60000, // 60 seconds - silent background refresh
    refetchOnWindowFocus: false,
    staleTime: 30000, // Consider data fresh for 30 seconds
  });
}