import heroUrl from '@/assets/home-hero.svg'

export function HomeHeroCard() {
  return (
    <div className="border-border bg-card aspect-[8/5] overflow-hidden rounded-xl border-[1.5px] md:aspect-auto md:min-h-52">
      <img src={heroUrl} alt="" className="h-full w-full object-cover" />
    </div>
  )
}
