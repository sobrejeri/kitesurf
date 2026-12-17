import { MP_ID, signedPaymentId, verifiedReceipt } from '@/lib/mercadopago-checkout';
import { mercadoPagoCall, mercadoPagoSettings, paymentDb } from '@/lib/mercadopago-server';

export const runtime='nodejs';
export async function POST(request:Request) {
  const settings=await mercadoPagoSettings();
  if(!settings) return new Response(null,{status:404});
  const id=signedPaymentId(request.url,request.headers.get('x-signature'),request.headers.get('x-request-id'),settings.secret);
  if(!id) return new Response(null,{status:401});
  try {
    const payment=await mercadoPagoCall(settings,'/v1/payments/'+id) as { live_mode?:boolean; status?:string; order?:{id?:string}; collector_id?:number };
    if(payment?.live_mode!==false || String(payment?.collector_id)!==settings.collector || payment?.status!=='approved')
      return new Response(null,{status:204});
    const orderId=String(payment.order?.id ?? '');
    if(!MP_ID.test(orderId)) return new Response(null,{status:422});
    const order=await mercadoPagoCall(settings,'/merchant_orders/'+orderId);
    const receipt=verifiedReceipt(payment,order,id,settings.collector);
    if(!receipt) return new Response(null,{status:422});
    const {data,error}=await paymentDb(settings).rpc('vento_settle_mercadopago_checkout',{
      p_reference:receipt.reference,p_mode:'sandbox',p_order:receipt.preferenceId,p_charge:receipt.paymentId,
      p_amount:receipt.amount,p_method:receipt.method,p_installments:receipt.installments,p_paid_at:receipt.paidAt,
    });
    if(error) return new Response(null,{status:503});
    return new Response(null,{status:data==='paid'||data==='unknown'||data==='review'?204:409});
  }catch {return new Response(null,{status:503});}
}
