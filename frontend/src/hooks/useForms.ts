import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { formsService } from '@/services/formsService'
import type { Form, FormCreateRequest, FormUpdateRequest } from '@/types/api'

/** Query keys: ['forms'] for the list, ['forms', id] for one form. */
export const formKeys = {
  all: ['forms'] as const,
  detail: (id: number) => ['forms', id] as const,
}

export function useForms() {
  return useQuery({ queryKey: formKeys.all, queryFn: formsService.list })
}

export function useForm(id: number | undefined) {
  return useQuery({
    queryKey: formKeys.detail(id ?? 0),
    queryFn: () => formsService.get(id as number),
    enabled: id !== undefined && Number.isFinite(id) && id > 0,
  })
}

export function useCreateForm() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: FormCreateRequest) => formsService.create(payload),
    onSuccess: (form: Form) => {
      queryClient.setQueryData(formKeys.detail(form.id), form)
      void queryClient.invalidateQueries({ queryKey: formKeys.all, exact: true })
    },
  })
}

export function useUpdateForm(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: FormUpdateRequest) => formsService.update(id, payload),
    onSuccess: (form: Form) => {
      queryClient.setQueryData(formKeys.detail(form.id), form)
      void queryClient.invalidateQueries({ queryKey: formKeys.all, exact: true })
    },
  })
}

export function useDeleteForm() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => formsService.remove(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: formKeys.detail(id) })
      void queryClient.invalidateQueries({ queryKey: formKeys.all, exact: true })
    },
  })
}

export function useDuplicateForm() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => formsService.duplicate(id),
    onSuccess: (form: Form) => {
      queryClient.setQueryData(formKeys.detail(form.id), form)
      void queryClient.invalidateQueries({ queryKey: formKeys.all, exact: true })
    },
  })
}
