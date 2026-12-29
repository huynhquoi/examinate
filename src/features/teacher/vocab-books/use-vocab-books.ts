import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteBook, listBooks, renameBook, setBookHidden, updateBookWord } from './vocab-books-api'

export const VOCAB_BOOKS_KEY = ['vocab-books']

export const useVocabBooks = () => useQuery({ queryKey: VOCAB_BOOKS_KEY, queryFn: listBooks })

function useBookMutation<TInput>(mutationFn: (input: TInput) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () => qc.invalidateQueries({ queryKey: VOCAB_BOOKS_KEY }),
  })
}

export const useSetBookHidden = () => useBookMutation(setBookHidden)
export const useRenameBook = () => useBookMutation(renameBook)
export const useDeleteBook = () => useBookMutation(deleteBook)
export const useUpdateBookWord = () => useBookMutation(updateBookWord)
