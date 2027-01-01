export function search(products, query) {
  const q=query.toLowerCase().replace(/,/g,'')
  const max=q.match(/(under|below|less than|within|up to|budget|max)\s*(?:of\s*)?(?:₹|rs\.?|inr)?\s*(\d+)/)
  const kinds=Object.entries({
    cover:/case|cover/, glass:/guard|gaurd|protector|glass/, audio:/earphone|headphone|earbud|audio|buds|headset|ear phone/,
    cable:/cable|wire\b/,charger:/charger|adapter/
  }).filter(([,re])=>re.test(q)).map(([kind])=>kind)
  const fit=q.match(/(?:iphone|galaxy|samsung|pixel|oneplus|redmi|s(?=\d\d))\s*\d+\s*(?:pro max|pro|ultra|plus|fe)?/i)
  const compact=s=>s.toLowerCase().replace(/samsung|galaxy|\s/g,'')
  const available=products.filter(p=>p.stock>0 &&
    (!kinds.length||kinds.includes(p.kind)) &&
    (!max||p.price<Number(max[2])+Number(['within','up to','budget','max'].includes(max[1]))) &&
    (!fit||!['cover','glass'].includes(p.kind)||compact(p.fit)===compact(fit[0])) &&
    (!/wireless|bluetooth/.test(q)||/wireless/i.test(p.name)) &&
    (!/\bwired\b/.test(q)||/\bwired\b/i.test(p.name)))
  return available.sort((a,b)=>a.price-b.price)
}
