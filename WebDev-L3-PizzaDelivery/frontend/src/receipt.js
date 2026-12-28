// Builds the receipt in the browser. The PDF library loads only when someone asks for one.
import {linesOf,paidAt} from './shop'
export async function downloadReceipt(order,items){
  const {PDFDocument,StandardFonts,rgb}=await import('pdf-lib')
  const pdf=await PDFDocument.create()
  const [plain,bold,serif]=await Promise.all([StandardFonts.Helvetica,StandardFonts.HelveticaBold,StandardFonts.TimesRoman].map(f=>pdf.embedFont(f)))
  const ink=rgb(.12,.09,.06),soft=rgb(.42,.36,.3),red=rgb(.8,.23,.13)
  // The built-in PDF fonts cannot draw every character, the rupee sign included.
  const safe=(text,font)=>[...String(text).replace(/\s+/g,' ')].map(c=>{try{font.encodeText(c);return c}catch{return '?'}}).join('')
  let page,y
  const sheet=()=>{page=pdf.addPage([420,595]);y=545}
  const wrap=(text,font,size,width)=>{
    const rows=['']
    for(let word of safe(text,font).split(' ')){
      while(font.widthOfTextAtSize(word,size)>width){
        let n=word.length
        while(font.widthOfTextAtSize(word.slice(0,n),size)>width)n--
        rows.push(word.slice(0,n));word=word.slice(n)
      }
      const next=(rows.at(-1)+' '+word).trim()
      if(font.widthOfTextAtSize(next,size)<=width)rows[rows.length-1]=next
      else rows.push(word)
    }
    return rows.filter(Boolean)
  }
  const write=(text,{font=plain,size=10,color=ink,gap=5,width=340}={})=>{
    for(const row of wrap(text,font,size,width)){
      if(y<60)sheet()
      page.drawText(row,{x:40,y,size,font,color})
      y-=size+gap
    }
  }
  const amount=(text,font=bold,size=11)=>page.drawText(text,{x:380-font.widthOfTextAtSize(text,size),y,size,font,color:ink})
  const rule=()=>{page.drawLine({start:{x:40,y},end:{x:380,y},thickness:.7,color:rgb(.85,.8,.74)});y-=20}
  sheet()
  page.drawText('forno',{x:40,y:y-6,size:34,font:serif,color:red})
  y-=36
  write('Receipt for order #'+order._id.slice(-6),{font:bold,size:12})
  write(new Date(paidAt(order)).toLocaleString('en-IN',{dateStyle:'long',timeStyle:'short'}),{color:soft})
  if(order.payment&&order.payment!=='demo')write('Payment '+order.payment,{color:soft})
  y-=6;rule()
  for(const {title,qty,price,picks} of linesOf(order)){
    if(y<90)sheet()
    amount('Rs '+price*qty)
    write(qty+' x '+(title||'Custom pizza'),{font:bold,size:11,width:260})
    write(picks.map(i=>items[i].name).join(', '),{size:9,color:soft,width:270})
    y-=8
  }
  if(y<130)sheet()
  rule();amount('Rs '+order.total,bold,14);write('Total',{font:bold,size:14});y-=12
  write('Deliver to',{font:bold});write(order.address,{color:soft})
  y-=12;write('Test payment. No money was charged and this is not a tax invoice.',{size:8,color:soft})
  const url=URL.createObjectURL(new Blob([await pdf.save()],{type:'application/pdf'}))
  const link=Object.assign(document.createElement('a'),{href:url,download:'forno-receipt-'+order._id.slice(-6)+'.pdf'})
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
}
