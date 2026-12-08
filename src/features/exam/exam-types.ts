export type ClientQuestion = {
  id: string
  group_id: string
  part: number
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
}

export type ClientGroup = {
  id: string
  part: number
  order_index: number
  image_path: string | null
  passages: string[]
}
