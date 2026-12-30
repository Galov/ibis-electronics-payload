'use client'

import { Text } from '@/i18n/Text'

import { Price } from '@/components/Price'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useCart } from '@payloadcms/plugin-ecommerce/client/react'
import { ShoppingCart } from 'lucide-react'
import Image from 'next/image'
import Link from '@/i18n/Link'
import { usePathname } from 'next/navigation'
import React, { useEffect, useMemo, useState } from 'react'

import { DeleteItemButton } from './DeleteItemButton'
import { EditItemQuantityButton } from './EditItemQuantityButton'
import { OpenCartButton } from './OpenCart'
import { Button } from '@/components/ui/button'
import { Product } from '@/payload-types'
import { getProductPrimaryImage } from '@/utilities/product'
import { ProductLink } from '@/components/ProductLink'

export function CartModal() {
  const { cart } = useCart()
  const [isOpen, setIsOpen] = useState(false)

  const pathname = usePathname()

  useEffect(() => {
    // Close the cart modal when the pathname changes.
    setIsOpen(false)
  }, [pathname])

  const totalQuantity = useMemo(() => {
    if (!cart || !cart.items || !cart.items.length) return undefined
    return cart.items.reduce((quantity, item) => (item.quantity || 0) + quantity, 0)
  }, [cart])

  return (
    <Sheet onOpenChange={setIsOpen} open={isOpen}>
      <SheetTrigger asChild>
        <OpenCartButton quantity={totalQuantity} />
      </SheetTrigger>

      <SheetContent className="h-dvh w-full sm:max-w-md">
        <SheetHeader className="shrink-0">
          <SheetTitle className="text-xl font-normal text-primary/85">
            <Text id="myCart" />
          </SheetTitle>

          <SheetDescription className="text-primary/55">
            <Text id="cartHelp" />
          </SheetDescription>
        </SheetHeader>

        {!cart || cart?.items?.length === 0 ? (
          <div className="flex flex-col items-center gap-3 pt-8 text-center">
            <ShoppingCart className="h-16 text-primary/35" />
            <p className="text-center text-2xl font-medium text-primary/75">
              <Text id="emptyCart" />
            </p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 px-2">
            <div className="flex min-w-0 flex-1 flex-col">
              <ul className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-2 py-4">
                {cart?.items?.map((item, i) => {
                  const product = item.product

                  if (typeof product !== 'object' || !item || !product || !product.slug)
                    return <React.Fragment key={i} />

                  const image = getProductPrimaryImage(product)
                  const price = product.price

                  return (
                    <li
                      className="flex w-full flex-col border-b border-black/5 py-4 last:border-b-0"
                      key={i}
                    >
                      <div className="relative flex flex-col gap-2 min-[25rem]:flex-row min-[25rem]:gap-3">
                        <div className="absolute left-12 top-0 z-40">
                          <DeleteItemButton item={item} />
                        </div>
                        <ProductLink
                          className="z-30 flex min-w-0 gap-3 min-[25rem]:flex-1"
                          product={product}
                        >
                          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md border border-black/8 bg-white">
                            {image?.url ? (
                              <Image
                                alt={image.alt}
                                className="h-full w-full rounded-md object-contain"
                                fill
                                sizes="64px"
                                src={image.url}
                              />
                            ) : null}
                          </div>

                          <span className="min-w-0 text-sm leading-5 wrap-anywhere text-primary/80">
                            {product.title}
                          </span>
                        </ProductLink>
                        <div className="flex flex-wrap items-center justify-between gap-2 min-[25rem]:min-h-16 min-[25rem]:shrink-0 min-[25rem]:flex-col min-[25rem]:items-end">
                          {typeof price === 'number' && (
                            <Price
                              amount={price}
                              className="flex justify-end text-right text-sm text-primary/70"
                              currencyCode="EUR"
                            />
                          )}
                          <div className="ml-auto flex h-8 flex-row items-center rounded-md border border-black/10 bg-white">
                            <EditItemQuantityButton item={item} type="minus" />
                            <p className="min-w-6 px-1 text-center">
                              <span className="w-full text-sm text-primary/70">
                                {item.quantity}
                              </span>
                            </p>
                            <EditItemQuantityButton item={item} type="plus" />
                          </div>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>

              <div className="shrink-0 border-t border-black/5 px-2 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5">
                <div className="text-sm text-primary/55">
                  {typeof cart?.subtotal === 'number' && (
                    <div className="mb-4 flex items-center justify-between">
                      <p>
                        <Text id="total" />
                      </p>
                      <Price
                        amount={cart?.subtotal}
                        className="text-right text-base text-primary/80"
                        currencyCode="EUR"
                      />
                    </div>
                  )}

                  <Button
                    asChild
                    className="h-12 w-full rounded-md bg-[rgb(1,55,186)] px-9 text-sm font-normal text-white hover:bg-[rgb(1,55,186)]"
                  >
                    <Link className="w-full" href="/checkout">
                      <Text id="checkout" />
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
