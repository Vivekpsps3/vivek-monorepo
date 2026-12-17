import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { BehaviorSubject, Subject } from "rxjs";
import { ConfirmService, SESSION_CONTEXT, ToastService } from "@vivek/ui";
import { SettingsComponent } from "./settings.component";

function settingsBody(hoursPerDay = "8") {
  return {
    flightaware: { configured: false, source: null, personal: false, last4: null },
    pto: { hours_per_day: hoursPerDay, sick_prompt_dismissed: false },
  };
}

describe("Travel settings", () => {
  let httpMock: HttpTestingController;

  function setup(presentation: "page" | "connection" = "page") {
    const users = new BehaviorSubject<{ id: number } | null>({ id: 1 });
    const cleared = new Subject<void>();
    TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: SESSION_CONTEXT,
          useValue: {
            get currentUser() { return users.value; },
            user$: users,
            cleared$: cleared,
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.componentRef.setInput("presentation", presentation);
    fixture.detectChanges();
    httpMock.expectOne("/travel/api/settings").flush(settingsBody());
    fixture.detectChanges();
    const component = fixture.componentInstance as SettingsComponent;
    return { fixture, component, users, cleared };
  }

  afterEach(() => httpMock?.verify());

  it("adopts hours per day from settings and saves changes", () => {
    const { component } = setup();
    const toast = TestBed.inject(ToastService);
    spyOn(toast, "success");
    expect(component.hours).toBe("8");
    expect(component.hoursDirty()).toBeFalse();
    component.editHours("7.5");
    expect(component.hoursDirty()).toBeTrue();
    component.saveHours();
    const req = httpMock.expectOne("/travel/api/settings/pto");
    expect(req.request.method).toBe("PUT");
    expect(req.request.body).toEqual({ hours_per_day: "7.5" });
    req.flush({ hours_per_day: "7.5", sick_prompt_dismissed: false });
    expect(component.hoursDirty()).toBeFalse();
    expect(toast.success).toHaveBeenCalledWith("Hours in a workday saved.");
  });

  it("only offers removal for a saved key when site schedules take precedence", async () => {
    const { component, fixture } = setup("connection");
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector("input[type=password]")).not.toBeNull();
    expect(root.textContent).not.toContain("Remove personal key");
    const flightaware = { configured: true, source: "environment" as const, personal: true, last4: null };
    component.data.set({ ...settingsBody(), flightaware });
    fixture.detectChanges();
    expect(root.querySelector("input[type=password]")).toBeNull();
    expect(root.textContent).toContain("Using the site’s FlightAware key");
    expect(root.textContent).toContain("Remove personal key");
    spyOn(TestBed.inject(ConfirmService), "ask").and.resolveTo(true);
    await component.clear();
    const remove = httpMock.expectOne("/travel/api/settings/flightaware");
    expect(remove.request.method).toBe("DELETE");
    remove.flush(null, { status: 204, statusText: "No Content" });
    fixture.detectChanges();
    expect(root.textContent).toContain("Using the site’s FlightAware key");
    expect(root.textContent).not.toContain("Remove personal key");
    expect(root.querySelector("input[type=password]")).toBeNull();
  });

  it("clears pending key work when the signed-in owner changes", () => {
    const { component, users } = setup("connection");
    component.key = "synthetic-old-owner-key";
    component.save();
    const pending = httpMock.expectOne("/travel/api/settings/flightaware");
    users.next({ id: 2 });
    expect(pending.cancelled).toBeTrue();
    expect(component.key).toBe("");
    expect(component.data()).toBeNull();
    expect(component.saving()).toBeFalse();
    expect(component.message()).toBe("");
  });

  it("clears visible settings and cancels a pending status read on session clearing", () => {
    const { component, cleared } = setup();
    component.load();
    const pending = httpMock.expectOne("/travel/api/settings");
    cleared.next();
    expect(pending.cancelled).toBeTrue();
    expect(component.data()).toBeNull();
    expect(component.key).toBe("");
    expect(component.hours).toBe("");
  });
});
