import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { fetchSubmissions, parseScenario } from '../api/mockClient';

export function submissionsQueryKey(scenario: string) {
  return ['submissions', scenario] as const;
}

export function useSubmissions() {
  const [searchParams] = useSearchParams();
  const scenario = parseScenario(searchParams.get('mock'));
  return useQuery({
    queryKey: submissionsQueryKey(scenario),
    queryFn: () => fetchSubmissions(scenario),
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}
