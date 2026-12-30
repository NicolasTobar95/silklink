// Respuestas de TMDB, IGDB y Twitch para las pruebas y el modo simulado (fase 3, tareas 3.2 y 3.9).
// Grabadas de las APIs reales el 2026-11-03 (T-56, T-65) con las mismas consultas que hacen worker/src/lib/tmdb.ts
// e igdb.ts, y recortadas a los campos que se leen: 6 resultados por búsqueda, 8 en IGDB, 14 pósters por item
// más el por defecto (TMDB lo trae más abajo en /images). El token de Twitch es falso: el real nunca se graba.
// El error 500 tampoco se puede grabar a pedido: su cuerpo es el que documenta cada API.
// Reglas del enrutador: un texto con "superman" trae resultados, uno con "falla" responde 500 y el resto, vacío.
// Para volver a grabar: consultas y recorte en docs/decisiones.md (T-65, punto 5).

const grabado = {
  "tmdb": {
    "searchMovie": {
      "page": 1,
      "results": [
        {
          "id": 1061474,
          "title": "Superman",
          "original_title": "Superman",
          "release_date": "2025-07-09",
          "poster_path": "/fvUJb08yatV2b3NUSwuYdQKYoFd.jpg",
          "genre_ids": [
            878,
            12,
            28
          ]
        },
        {
          "id": 1924,
          "title": "Superman",
          "original_title": "Superman",
          "release_date": "1978-12-14",
          "poster_path": "/esDQ66ANmrYR87NxAoP5IpErqwa.jpg",
          "genre_ids": [
            878,
            28,
            12
          ]
        },
        {
          "id": 8536,
          "title": "Superman II. La aventura continúa",
          "original_title": "Superman II",
          "release_date": "1980-12-04",
          "poster_path": "/3ymtd76B8SkEcd51tQ1mzNf36s3.jpg",
          "genre_ids": [
            878,
            28,
            12
          ]
        },
        {
          "id": 1452,
          "title": "Superman Returns",
          "original_title": "Superman Returns",
          "release_date": "2006-06-28",
          "poster_path": "/rtRlig4q4kUO1AzN7o7dzRIqzxI.jpg",
          "genre_ids": [
            878,
            28,
            12
          ]
        },
        {
          "id": 9531,
          "title": "Superman III",
          "original_title": "Superman III",
          "release_date": "1983-06-17",
          "poster_path": "/d0s7bQpDXKVIeIj3HZZYTvJGCWv.jpg",
          "genre_ids": [
            35,
            878,
            28,
            12
          ]
        },
        {
          "id": 209112,
          "title": "Batman vs Superman. El amanecer de la justicia",
          "original_title": "Batman v Superman: Dawn of Justice",
          "release_date": "2016-03-23",
          "poster_path": "/mS3t9puIjLKgoex82cu9d6G0835.jpg",
          "genre_ids": [
            28,
            12,
            14
          ]
        }
      ],
      "total_pages": 11,
      "total_results": 217
    },
    "searchTv": {
      "page": 1,
      "results": [
        {
          "id": 95057,
          "name": "Superman y Lois",
          "original_name": "Superman & Lois",
          "first_air_date": "2021-02-23",
          "poster_path": "/hlMO1juHPuaiyL27BDLUcAvxmqq.jpg",
          "genre_ids": [
            18,
            10765
          ]
        },
        {
          "id": 4303,
          "name": "Superman: La serie animada",
          "original_name": "Superman: The Animated Series",
          "first_air_date": "1996-09-06",
          "poster_path": "/dL1W5AxwCtZ8kZhARPiyo1wwv5V.jpg",
          "genre_ids": [
            16,
            10759,
            10765,
            10762
          ]
        },
        {
          "id": 12662,
          "name": "Las aventuras de Superman",
          "original_name": "Adventures of Superman",
          "first_air_date": "1952-09-19",
          "poster_path": "/3eKmwXE2A394l3GB9eIOy7kYm25.jpg",
          "genre_ids": [
            10759,
            10765,
            18,
            35,
            10751
          ]
        },
        {
          "id": 10223,
          "name": "Superman",
          "original_name": "Superman",
          "first_air_date": "1988-09-17",
          "poster_path": "/3f7IqbwUqtp5iRNMHXj7cUoTPOk.jpg",
          "genre_ids": [
            16,
            10759,
            10762,
            10765
          ]
        },
        {
          "id": 4515,
          "name": "Lois y Clark: Las nuevas aventuras de Superman",
          "original_name": "Lois & Clark: The New Adventures of Superman",
          "first_air_date": "1993-09-12",
          "poster_path": "/veNiZIiBsSWSAfVcJzudcuD7N0e.jpg",
          "genre_ids": [
            10759,
            18,
            10765,
            35
          ]
        },
        {
          "id": 125928,
          "name": "Mis aventuras con Superman",
          "original_name": "My Adventures with Superman",
          "first_air_date": "2023-07-07",
          "poster_path": "/63Z0Xlxl6STZk1wHXPN7IYaydgz.jpg",
          "genre_ids": [
            16,
            10759,
            10765
          ]
        }
      ],
      "total_pages": 2,
      "total_results": 29
    },
    "empty": {
      "page": 1,
      "results": [],
      "total_pages": 1,
      "total_results": 0
    },
    "movie1924": {
      "id": 1924,
      "title": "Superman",
      "original_title": "Superman",
      "release_date": "1978-12-14",
      "genres": [
        {
          "id": 878,
          "name": "Ciencia ficción"
        },
        {
          "id": 28,
          "name": "Acción"
        },
        {
          "id": 12,
          "name": "Aventura"
        }
      ],
      "overview": "Desde una galaxia remota, un recién nacido es enviado por sus padres al espacio debido a la inminente destrucción del planeta donde viven. La nave aterriza en la Tierra, y el niño es adoptado por unos granjeros que le inculcan los mejores valores humanos. Con los años el joven se irá a Metrópolis y allí usará sus poderes sobrenaturales para luchar contra el mal.",
      "vote_average": 7.165,
      "vote_count": 4488,
      "poster_path": "/esDQ66ANmrYR87NxAoP5IpErqwa.jpg"
    },
    "movie1924Images": {
      "id": 1924,
      "posters": [
        {
          "file_path": "/d7px1FQxW4tngdACVRsCSaZq0Xl.jpg"
        },
        {
          "file_path": "/E5Ks3bJRyaWo3uumWdZUFYYjZU.jpg"
        },
        {
          "file_path": "/hIGd3cCo8CxerraWd8KLxzcgsEm.jpg"
        },
        {
          "file_path": "/sSreY644BSjyxLwPqdqjW1J8ial.jpg"
        },
        {
          "file_path": "/gkxhIg4oPUTX8E78AG3D2pLoH38.jpg"
        },
        {
          "file_path": "/pyRc5TSuKS3jWLLbIoOyjqeLv6i.jpg"
        },
        {
          "file_path": "/z6fQoig4SchqMiUaRmgMmPGTUt3.jpg"
        },
        {
          "file_path": "/gAhNgqs5hWMegVkrnlKlUuL3ySU.jpg"
        },
        {
          "file_path": "/8lYL4HYze3lhlyXYl8IoaJrVC2B.jpg"
        },
        {
          "file_path": "/q3Qykoa1eQHhwWU1d04cMahiGTy.jpg"
        },
        {
          "file_path": "/6Tarl5jBDSiclMmXtKaArK77Fu3.jpg"
        },
        {
          "file_path": "/goTVwbD3sxgxuYVWdrzTuLQGCd8.jpg"
        },
        {
          "file_path": "/jvb6wDrp3LNyZnOxdNDeSx2IhO1.jpg"
        },
        {
          "file_path": "/38lzNnjYIgVSmIooGSEUe0dBJhF.jpg"
        },
        {
          "file_path": "/esDQ66ANmrYR87NxAoP5IpErqwa.jpg"
        }
      ]
    },
    "movie1061474": {
      "id": 1061474,
      "title": "Superman",
      "original_title": "Superman",
      "release_date": "2025-07-09",
      "genres": [
        {
          "id": 878,
          "name": "Ciencia ficción"
        },
        {
          "id": 12,
          "name": "Aventura"
        },
        {
          "id": 28,
          "name": "Acción"
        }
      ],
      "overview": "En un mundo que ha perdido la fe en la bondad, Superman lucha por reconciliar su herencia kryptoniana con los valores humanos que moldearon su carácter. Criado en la Tierra, representa la verdad, la justicia y el estilo americano, pero debe enfrentarse a un mundo cínico que cuestiona sus ideales. Entre el deber de proteger a la humanidad y la búsqueda de su identidad, Superman demuestra que la esperanza y la bondad nunca pasan de moda, incluso en los tiempos más oscuros, inspirando a otros a creer en un futuro mejor.",
      "vote_average": 7.322,
      "vote_count": 5702,
      "poster_path": "/fvUJb08yatV2b3NUSwuYdQKYoFd.jpg"
    },
    "movie1061474Images": {
      "id": 1061474,
      "posters": [
        {
          "file_path": "/ldyfo0BKmz5rWtJJKCvwaNS4cJT.jpg"
        },
        {
          "file_path": "/pAxYNjhGf9wEn4moyRp528HtfNn.jpg"
        },
        {
          "file_path": "/udMfX8YjaJ3fhArOa4RgbNkJi3P.jpg"
        },
        {
          "file_path": "/tIyTyE9sOMR9XO9jeWdW4r9ulaB.jpg"
        },
        {
          "file_path": "/dYDOniOCJEgMOE6J4TT8UstAZqy.jpg"
        },
        {
          "file_path": "/faHhaLYmXCbOIuR6StKaX2a780f.jpg"
        },
        {
          "file_path": "/51uqWhxKrwxfdk9e1V1AnkfjnaP.jpg"
        },
        {
          "file_path": "/m0BhLGH7FmwIdkfbuygNRGCsKTL.jpg"
        },
        {
          "file_path": "/nDHOQAyLVJ82P4rgmZHXDUszELL.jpg"
        },
        {
          "file_path": "/wPLysNDLffQLOVebZQCbXJEv6E6.jpg"
        },
        {
          "file_path": "/fmDKJWb8tRLLZPYVzIoaBZzzlAc.jpg"
        },
        {
          "file_path": "/oe5TVF6GQDESLsGiFrN6GyJEekh.jpg"
        },
        {
          "file_path": "/8ixB1k2GcJbMbmw8Q7QmJxKi3ie.jpg"
        },
        {
          "file_path": "/ombsmhYUqR4qqOLOxAyr5V8hbyv.jpg"
        },
        {
          "file_path": "/fvUJb08yatV2b3NUSwuYdQKYoFd.jpg"
        }
      ]
    },
    "tv4303": {
      "id": 4303,
      "name": "Superman: La serie animada",
      "original_name": "Superman: The Animated Series",
      "first_air_date": "1996-09-06",
      "genres": [
        {
          "id": 16,
          "name": "Animación"
        },
        {
          "id": 10759,
          "name": "Action & Adventure"
        },
        {
          "id": 10765,
          "name": "Sci-Fi & Fantasy"
        },
        {
          "id": 10762,
          "name": "Kids"
        }
      ],
      "overview": "\"Superman: La serie animada\" es una serie animada protagonizada por Superman, y fue transmitida entre 1996 y 2000 por Warner Brothers. Fue producida por Bruce Timm y Paul Dini, y forma parte del mismo universo de ficción que \"Batman: La serie animada\", \"Batman del futuro\", \"Liga de la Justicia\" y \"Liga de la Justicia Ilimitada\". A diferencia de otras versiones animadas previas de Superman, esta serie no está dirigida a un público infantil sino a un grupo de más edad, más conocedor de las historietas de super héroes. Las aventuras no tienen un \"mensaje\" y los personajes no son unidimensionalmente \"buenos\" o \"malos\". La acción tiene un buen grado de violencia, y en más de una ocasión hay personajes que son asesinados o condenados a la pena de muerte.",
      "vote_average": 7.7,
      "vote_count": 394,
      "poster_path": "/dL1W5AxwCtZ8kZhARPiyo1wwv5V.jpg"
    },
    "tv4303Images": {
      "id": 4303,
      "posters": [
        {
          "file_path": "/p7FauEh0yeZtIPWnD3pBvG6j8sd.jpg"
        },
        {
          "file_path": "/qDKIuFtnmP9bNvOOjZ5lqAy3QnC.jpg"
        },
        {
          "file_path": "/6oSI3vAgtGVWQyJrCR6AgIvO9W2.jpg"
        },
        {
          "file_path": "/dL1W5AxwCtZ8kZhARPiyo1wwv5V.jpg"
        },
        {
          "file_path": "/1c5B9t7VNyQ1hctwSyrNYzwdV4D.jpg"
        },
        {
          "file_path": "/5w3P3BT4teVWTNLwJkdVGuEWRLt.jpg"
        },
        {
          "file_path": "/7O9fuonA2A9PH1npG5Lf6oEdgRL.jpg"
        },
        {
          "file_path": "/7lhG7XSz0VkbUtXoXtUVdjDrUx6.jpg"
        },
        {
          "file_path": "/b8m4VFm9D63K6Z5orZmbEJHDR4J.jpg"
        },
        {
          "file_path": "/m5JEoKS4ZYfiV2gYTax48kR1tcP.jpg"
        },
        {
          "file_path": "/9N6v82nea8IIQIkEidmq4dUNjcH.jpg"
        },
        {
          "file_path": "/eyLQf8naKHy8FHGtle0nVZ1RShv.jpg"
        },
        {
          "file_path": "/ivZAE1y2tAY4BnarONr3Lob6t98.jpg"
        },
        {
          "file_path": "/sPDJUJT8u9b2muJawPVXyz6Adqr.jpg"
        }
      ]
    },
    "notFound": {
      "success": false,
      "status_code": 34,
      "status_message": "The resource you requested could not be found."
    }
  },
  "igdb": {
    "search": [
      {
        "id": 3005,
        "name": "Superman: The New Superman Adventures",
        "first_release_date": 928108800,
        "cover": {
          "id": 107694,
          "image_id": "co2b3i"
        }
      },
      {
        "id": 207162,
        "name": "Superman",
        "cover": {
          "id": 230240,
          "image_id": "co4xnk"
        }
      },
      {
        "id": 81522,
        "name": "Superman",
        "first_release_date": 725760000,
        "cover": {
          "id": 588705,
          "image_id": "cocm8x"
        }
      },
      {
        "id": 227652,
        "name": "Superman III",
        "cover": {
          "id": 271625,
          "image_id": "co5tl5"
        }
      },
      {
        "id": 344203,
        "name": "Superman: The Actionscript Adventure",
        "first_release_date": 1515888000,
        "cover": {
          "id": 501595,
          "image_id": "coar17"
        }
      },
      {
        "id": 68440,
        "name": "Superman",
        "first_release_date": 567475200,
        "cover": {
          "id": 460083,
          "image_id": "co9v03"
        }
      },
      {
        "id": 361718,
        "name": "Superman",
        "first_release_date": 1321488000,
        "cover": {
          "id": 480416,
          "image_id": "coaaow"
        }
      },
      {
        "id": 131546,
        "name": "Superman",
        "first_release_date": 599529600,
        "cover": {
          "id": 290528,
          "image_id": "co6868"
        }
      }
    ],
    "game3005": [
      {
        "id": 3005,
        "cover": {
          "id": 107694,
          "image_id": "co2b3i"
        },
        "first_release_date": 928108800,
        "genres": [
          {
            "id": 5,
            "name": "Shooter"
          },
          {
            "id": 31,
            "name": "Adventure"
          }
        ],
        "name": "Superman: The New Superman Adventures",
        "screenshots": [
          {
            "id": 1226589,
            "image_id": "scqafx"
          },
          {
            "id": 1226590,
            "image_id": "scqafy"
          },
          {
            "id": 1226591,
            "image_id": "scqafz"
          },
          {
            "id": 7337,
            "image_id": "furmpqv3oshyacgm0iwa"
          }
        ],
        "summary": "Superman: The New Adventures, often referred to as Superman 64, is a 1999 adventure video game developed and published by Titus Software for the Nintendo 64 video game console. The game is based on the television series Superman: The Ani...",
        "total_rating": 19.05796007181497,
        "total_rating_count": 34
      }
    ]
  }
};

export const tmdb = grabado.tmdb;

export const igdb = {
  token: { access_token: "token-de-prueba", expires_in: 5_000_000, token_type: "bearer" },
  ...grabado.igdb,
};

const json = (data: unknown, status = 200) => Response.json(data, { status });

/** Respuesta simulada para una URL de TMDB, IGDB o Twitch; null si la URL no es de ellas */
export async function respuestaExterna(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.hostname === "api.themoviedb.org") {
    const path = url.pathname.replace(/^\/3/, "");
    const q = url.searchParams.get("query")?.toLowerCase() ?? "";
    if (path.startsWith("/search/")) {
      if (q.includes("falla")) return json({ status_code: 11, status_message: "Internal error.", success: false }, 500);
      if (!q.includes("superman")) return json(tmdb.empty);
      return json(path === "/search/movie" ? tmdb.searchMovie : tmdb.searchTv);
    }
    const detalles: Record<string, unknown> = {
      "/movie/1924": tmdb.movie1924,
      "/movie/1924/images": tmdb.movie1924Images,
      "/movie/1061474": tmdb.movie1061474,
      "/movie/1061474/images": tmdb.movie1061474Images,
      "/tv/4303": tmdb.tv4303,
      "/tv/4303/images": tmdb.tv4303Images,
    };
    return path in detalles ? json(detalles[path]) : json(tmdb.notFound, 404);
  }
  if (url.hostname === "id.twitch.tv" && url.pathname === "/oauth2/token") return json(igdb.token);
  if (url.hostname === "api.igdb.com" && url.pathname === "/v4/games") {
    const body = (await request.text()).toLowerCase();
    if (body.includes("falla")) return json([{ title: "Internal Error", status: 500 }], 500);
    if (body.startsWith("search ")) return json(body.includes("superman") ? igdb.search : []);
    return json(body.includes("where id = 3005;") ? igdb.game3005 : []);
  }
  return null;
}
