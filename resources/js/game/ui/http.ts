// JSON fetch helpers for the game endpoints (Laravel XSRF cookie aware).

export class HttpError extends Error {
    constructor(
        public readonly status: number,
        message: string,
    ) {
        super(message);
        this.name = 'HttpError';
    }
}

function readCookie(name: string): string | null {
    const prefix = `${name}=`;
    const match = document.cookie
        .split('; ')
        .find((part) => part.startsWith(prefix));

    return match ? decodeURIComponent(match.slice(prefix.length)) : null;
}

function friendlyStatus(status: number): string {
    switch (status) {
        case 419:
            return 'La sesión caducó. Recarga la página para seguir.';
        case 429:
            return 'Vas muy rápido: espera unos segundos antes de volver a intentarlo.';
        case 404:
            return 'No encontramos este nivel.';
        case 403:
            return 'Este nivel aún está bloqueado.';
        case 409:
            return 'Todavía estamos revisando tu entrega anterior. Espera un momento.';
        case 503:
            return 'El refugio está muy ocupado ahora mismo. Inténtalo de nuevo en unos segundos.';
        default:
            return status >= 500
                ? 'El refugio tuvo un problema al revisar tu respuesta. Inténtalo de nuevo.'
                : 'No se pudo completar la petición.';
    }
}

async function messageFrom(response: Response): Promise<string> {
    try {
        const body = (await response.json()) as { message?: unknown };

        if (
            response.status === 422 &&
            typeof body.message === 'string' &&
            body.message !== ''
        ) {
            return body.message;
        }
    } catch {
        // non-JSON body: fall through to the generic message
    }

    return friendlyStatus(response.status);
}

export async function postJson<TResponse>(
    url: string,
    body: unknown = {},
): Promise<TResponse> {
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };
    const xsrf = readCookie('XSRF-TOKEN');

    if (xsrf) {
        headers['X-XSRF-TOKEN'] = xsrf;
    }

    let response: Response;

    try {
        response = await fetch(url, {
            method: 'POST',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify(body),
        });
    } catch {
        throw new HttpError(
            0,
            'No hay conexión con el refugio. Revisa tu red e inténtalo otra vez.',
        );
    }

    if (!response.ok) {
        throw new HttpError(response.status, await messageFrom(response));
    }

    return (await response.json()) as TResponse;
}

export function errorText(error: unknown): string {
    return error instanceof Error
        ? error.message
        : 'Algo salió mal. Inténtalo de nuevo.';
}
