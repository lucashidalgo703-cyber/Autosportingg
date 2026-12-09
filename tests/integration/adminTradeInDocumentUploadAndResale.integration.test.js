import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';

const env = await bootIsolatedReplica({ listen: false });
let passed = 0;

try {
    process.env.BUYER_PORTAL_DOCUMENT_KEY = crypto.randomBytes(48).toString('hex');
    const { seedMobileCrm } = await import('../fixtures/mobileCrmFixtures.js');
    const { seedBuyerPortalFixtures } = await import('../fixtures/buyerPortalFixtures.js');
    const service = await import('../../src/services/buyerPortalService.js');
    const { createLoginSession, validateLoginSession } = await import('../../src/services/authSessionService.js');

    const fixture = await seedMobileCrm(env.models);
    const buyers = await seedBuyerPortalFixtures(env.models, fixture);
    await service.createBuyerPortalIndexes();

    const owner = await validateLoginSession(fixture.sessions[0].token);
    const asUser = async (index, permissions) => {
        await env.models.AdminUser.updateOne({ _id: fixture.users[index]._id }, { $set: { permissions } });
        const user = await env.models.AdminUser.findById(fixture.users[index]._id);
        const session = await createLoginSession(user);
        return validateLoginSession(session.token);
    };

    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`ok ${passed} - ${name}`);
    };

    // Vincular el vehículo recibido en permuta con un Car en Stock
    const tradeInCar = await env.models.Car.create({
        brand: 'Volkswagen',
        name: 'Virtus',
        year: 2020,
        km: 52000,
        fuel: 'Nafta',
        condition: 'Usado',
        plateOrVin: 'AE100QS',
        price: 18500000,
        currency: 'ARS',
        agencyOwned: true,
        status: 'Disponible'
    });
    await env.models.Sale.updateOne(
        { _id: buyers.withTradeIn, 'tradeIns._id': buyers.tradeInId },
        { $set: { 'tradeIns.$.linkedStockCarId': tradeInCar._id, 'tradeIns.$.plate': 'AE100QS' } }
    );

    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
    const jpgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    let uploadedTitleId;

    await test('owner / gestoria.write puede cargar documentacion entregada por el cliente y actualiza ficha de Stock', async () => {
        const resTitle = await service.uploadAdminTradeInDocument(
            owner,
            {
                saleId: buyers.withTradeIn,
                tradeInId: buyers.tradeInId,
                requirementKey: 'title',
                description: 'Título entregado en agencia'
            },
            { buffer: pdfBytes, originalname: 'titulo-virtus.pdf' }
        );
        assert.equal(resTitle.duplicate, false);
        assert.equal(resTitle.entry.origin, 'agency');
        assert.equal(resTitle.entry.status, 'received');
        assert.equal(resTitle.entry.description, 'Título entregado en agencia');
        uploadedTitleId = resTitle.entry.id;

        const resFront = await service.uploadAdminTradeInDocument(
            owner,
            { saleId: buyers.withTradeIn, tradeInId: buyers.tradeInId, requirementKey: 'registration_cards', side: 'front' },
            { buffer: jpgBytes, originalname: 'cedula-frente.jpg' }
        );
        const resBack = await service.uploadAdminTradeInDocument(
            owner,
            { saleId: buyers.withTradeIn, tradeInId: buyers.tradeInId, requirementKey: 'registration_cards', side: 'back' },
            { buffer: jpgBytes, originalname: 'cedula-dorso.jpg' }
        );
        assert.equal(resFront.entry.slot, 'cedula-1-front');
        assert.equal(resBack.entry.slot, 'cedula-1-back');

        const updatedCar = await env.models.Car.findById(tradeInCar._id).lean();
        assert.equal(updatedCar.documentation?.tituloAutomotor, 'recibido');
        assert.equal(updatedCar.documentation?.cedulaVerde, 'recibido');
    });

    await test('usuario solo lectura (gestoria.read) recibe 403 al intentar cargar documentacion', async () => {
        const readerOnly = await asUser(3, ['gestoria.read']);
        await assert.rejects(
            () => service.uploadAdminTradeInDocument(
                readerOnly,
                { saleId: buyers.withTradeIn, tradeInId: buyers.tradeInId, requirementKey: 'domain_report' },
                { buffer: pdfBytes, originalname: 'dominio.pdf' }
            ),
            err => err.status === 403
        );
    });

    await test('al generarse una NUEVA VENTA del mismo vehiculo, su documentacion cargada ya figura automaticamente en Venta y en Gestoria', async () => {
        const newBuyer = await env.models.Client.create({ fullName: 'Comprador Reventa Virtus', phone: '2974000111' });
        const resale = await env.models.Sale.create({
            vehicleId: tradeInCar._id,
            clientId: newBuyer._id,
            status: 'confirmada',
            salePrice: 19500000,
            saleCurrency: 'ARS',
            paymentMethod: 'contado'
        });

        // 1. Consulta desde la ficha de la nueva venta por carId
        const byCar = await service.adminDocuments(owner, { carId: String(tradeInCar._id) });
        assert.equal(byCar.isInheritedFromTradeIn, true);
        const titleGroup = byCar.groups.find(g => g.key === 'title');
        assert.equal(titleGroup.complete, true);
        assert.equal(titleGroup.entries[0].id, uploadedTitleId);
        const cardsGroup = byCar.groups.find(g => g.key === 'registration_cards');
        assert.equal(cardsGroup.complete, true);
        assert.equal(cardsGroup.entries.length, 2);

        // 2. Consulta desde Gestoría sobre la nueva venta (saleId de reventa sin trade-ins propios)
        const byResale = await service.adminDocuments(owner, { saleId: String(resale._id) });
        assert.equal(byResale.isInheritedFromTradeIn, true);
        assert.equal(byResale.groups.find(g => g.key === 'title').entries[0].id, uploadedTitleId);

        // 3. Usuario de Gestoría vinculado solo a la reventa puede abrir el archivo privado heredado
        await env.models.Gestoria.create({ saleId: resale._id, vehicleId: tradeInCar._id, title: 'Transferencia Virtus', type: 'Transferencia Egreso', status: 'Presentado' });
        const gestoriaReader = await asUser(3, ['gestoria.read']);
        const access = await service.documentAccess(uploadedTitleId, null, gestoriaReader);
        const signed = new URL(access.url, 'https://fixture.test').searchParams.get('access');
        const decrypted = await service.readPrivateDocument(uploadedTitleId, signed);
        assert.deepEqual(decrypted.buffer, pdfBytes);

        // 4. En "Documentación para el comprador" de la nueva venta aparecen cargados automáticamente los documentos del dueño anterior
        const delivery = await import('../../src/services/buyerDeliveryDocumentService.js');
        const [firstLoad, secondLoad] = await Promise.all([
            delivery.adminDeliveryDocuments(owner, String(resale._id)),
            delivery.adminDeliveryDocuments(owner, String(resale._id))
        ]);
        const deliveryList = await delivery.adminDeliveryDocuments(owner, String(resale._id));
        assert.equal(deliveryList.documents.length, 3, JSON.stringify(deliveryList.documents));
        assert.ok(firstLoad.documents.length <= 3 && secondLoad.documents.length <= 3);

        const inheritedTitle = deliveryList.documents.find(d => d.type === 'title');
        const inheritedFront = deliveryList.documents.find(d => d.type === 'registration_front');
        const inheritedBack = deliveryList.documents.find(d => d.type === 'registration_back');
        assert.ok(inheritedTitle && inheritedFront && inheritedBack);
        assert.equal(inheritedTitle.state, 'draft');
        assert.equal(inheritedTitle.inheritedFromPreviousOwner, true);
        assert.match(inheritedTitle.description, /dueño anterior/i);

        // Verificar que el archivo re-cifrado en Documentación para el comprador se abre y descifra idéntico al original
        const delAccess = await delivery.deliveryDocumentAccess(inheritedTitle.id, { adminUser: owner });
        const delToken = new URL(delAccess.url, 'https://fixture.test').searchParams.get('access');
        const delRead = await delivery.readDeliveryPortalFile(inheritedTitle.id, delToken);
        assert.deepEqual(delRead.buffer, pdfBytes);

        // Y se puede publicar al nuevo comprador sin errores
        const published = await delivery.publishDeliveryDocument(owner, inheritedTitle.id, {
            revision: inheritedTitle.revision,
            confirmationKey: deliveryList.recipient.confirmationKey
        });
        assert.equal(published.entry.state, 'published');
    });

    console.log(`PASS: ${passed} admin trade-in upload & resale document carry-over scenarios.`);
} finally {
    await env.stop();
}
