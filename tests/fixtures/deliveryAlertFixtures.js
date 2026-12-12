// Only used with the disposable local database.
export async function seedDeliveryAlerts(models, fixtures, now = new Date()) {
    const { Car, Sale } = models;
    const { cars, client, users } = fixtures;
    const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Argentina/Buenos_Aires'}).format(now);
    const date = days => new Date(Date.parse(today + 'T00:00:00Z') + 86400000 * days);
    const patchCar = (i, values) => Car.updateOne({_id:cars[i]._id}, {$set:values});
    await Promise.all([
        patchCar(1,{brand:'Fiat',name:'Cronos',fuel:'Nafta',images:['/__fixture-media/buyer-cronos.jpg']}),
        patchCar(3,{brand:'Renault',name:'Duster',fuel:'Nafta',images:['/__fixture-media/buyer-duster.jpg']}),
        ...[5,6].map(i=>patchCar(i,{sold:true,status:'Vendido',soldAt:date(-1)}))
    ]);
    const makeSale = (i, seller, fields) => Sale.create({
        clientId:client._id, vehicleId:cars[i]._id, assignedTo:users[seller]._id,
        salePrice:25000,saleCurrency:'USD',saleDate:date(-5),salesperson:users[seller].name,...fields
    });
    const docsOnly = await makeSale(4,1,{status:'entregada',actualDeliveryDate:date(-3),deliveryStatus:'entregado',documentationStatus:'completo',expedienteStatus:'listo',expedienteDueDate:date(-2)});
    const carOnly = await makeSale(5,1,{status:'pendiente_entrega',deliveryStatus:'listo_para_entregar',estimatedDeliveryDate:date(0),expedienteStatus:'entregado',documentationStatus:'completo'});
    const both = await makeSale(6,2,{status:'confirmada',deliveryStatus:'preparando',estimatedDeliveryDate:date(3),expedienteStatus:'en_proceso',documentationStatus:'parcial',expedienteDueDate:date(2)});
    return {docsOnly,carOnly,both};
}
