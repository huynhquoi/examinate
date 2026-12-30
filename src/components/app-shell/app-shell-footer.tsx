export function AppShellFooter() {
  return (
    <footer className="border-border text-muted-foreground mt-auto flex w-full print:hidden flex-col items-center justify-between gap-1 border-t py-5 text-center text-xs sm:flex-row sm:text-left">
      <span>© {new Date().getFullYear()} Lyn TOEIC</span>
      <span>Tài liệu luyện tập nội bộ — vui lòng không chia sẻ ra ngoài lớp.</span>
    </footer>
  )
}
