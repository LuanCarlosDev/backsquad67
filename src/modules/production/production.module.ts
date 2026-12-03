import { Module } from '@nestjs/common';
import { ProductionController } from './production.controller';
import { ProductionService } from './production.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  // ProductsController antes de ProductionController para que /production/products
  // seja registrado antes de /production/:id e o parâmetro :id não capture "products".
  controllers: [ProductsController, ProductionController],
  providers: [ProductionService, ProductsService],
  exports: [ProductionService, ProductsService],
})
export class ProductionModule {}
