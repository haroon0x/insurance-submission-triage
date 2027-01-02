import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { fetchSubmission, parseScenario } from '../api/mockClient';

export function submissionQueryKey(id: string, scenario: string) {
  return ['submission', id, scenario] as const;
}

export function useSubmission(id: string | undefined) {
  const [searchParams] = useSearchParams();
  const scenario = parseScenario(searchParams.get('mock'));
  return useQuery({
    queryKey: submissionQueryKey(id ?? 'unknown', scenario),
    queryFn: () => fetchSubmission(id ?? '', scenario),
    enabled: Boolean(id),
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}
